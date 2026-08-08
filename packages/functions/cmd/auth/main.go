package main

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/aws/aws-lambda-go/events"
	"github.com/aws/aws-lambda-go/lambda"
	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

var (
	tableName      string
	invitationCode string
	jwtSecret      string
	db             *dynamodb.Client
)

func init() {
	tableName = os.Getenv("TABLE_NAME")
	invitationCode = os.Getenv("INVITATION_CODE")
	jwtSecret = os.Getenv("JWT_SECRET")
	cfg, _ := awsconfig.LoadDefaultConfig(context.Background())
	db = dynamodb.NewFromConfig(cfg)
}

// ── DynamoDB items ────────────────────────────────────────────────────────────

type Company struct {
	PK        string `dynamodbav:"pk"`
	Name      string `dynamodbav:"name"`
	CreatedAt string `dynamodbav:"createdAt"`
}

type User struct {
	PK           string `dynamodbav:"pk"`
	CompanyID    string `dynamodbav:"companyId"`
	Email        string `dynamodbav:"email"`
	PasswordHash string `dynamodbav:"passwordHash"`
	Role         string `dynamodbav:"role"`
	CreatedAt    string `dynamodbav:"createdAt"`
}

// ── Token ─────────────────────────────────────────────────────────────────────

type tokenPayload struct {
	Email     string `json:"email"`
	CompanyID string `json:"companyId"`
	Exp       int64  `json:"exp"`
}

func makeToken(email, companyID string) string {
	payload, _ := json.Marshal(tokenPayload{
		Email:     email,
		CompanyID: companyID,
		Exp:       time.Now().Add(24 * time.Hour).Unix(),
	})
	enc := base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, []byte(jwtSecret))
	mac.Write([]byte(enc))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return enc + "." + sig
}

// ── HTTP helpers ──────────────────────────────────────────────────────────────

func headers() map[string]string {
	return map[string]string{
		"Content-Type":                "application/json",
		"Access-Control-Allow-Origin": "*",
	}
}

func respond(status int, body any) (events.APIGatewayV2HTTPResponse, error) {
	b, _ := json.Marshal(body)
	return events.APIGatewayV2HTTPResponse{StatusCode: status, Headers: headers(), Body: string(b)}, nil
}

// ── Register ──────────────────────────────────────────────────────────────────

type registerRequest struct {
	CompanyName    string `json:"companyName"`
	Email          string `json:"email"`
	Password       string `json:"password"`
	InvitationCode string `json:"invitationCode"`
}

func register(ctx context.Context, body string) (events.APIGatewayV2HTTPResponse, error) {
	var req registerRequest
	if err := json.Unmarshal([]byte(body), &req); err != nil {
		return respond(http.StatusBadRequest, map[string]string{"error": "invalid body"})
	}
	if req.CompanyName == "" || req.Email == "" || req.Password == "" || req.InvitationCode == "" {
		return respond(http.StatusBadRequest, map[string]string{"error": "all fields are required"})
	}
	if req.InvitationCode != invitationCode {
		return respond(http.StatusForbidden, map[string]string{"error": "invalid invitation code"})
	}

	// Check email not taken
	userPK := "user#" + req.Email
	existing, err := db.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(tableName),
		Key:       map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: userPK}},
	})
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": "db error"})
	}
	if existing.Item != nil {
		return respond(http.StatusConflict, map[string]string{"error": "email already registered"})
	}

	// Hash password
	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": "could not hash password"})
	}

	// Create company
	companyID := uuid.NewString()
	company := Company{
		PK:        "company#" + companyID,
		Name:      req.CompanyName,
		CreatedAt: time.Now().UTC().Format(time.RFC3339),
	}
	companyItem, _ := attributevalue.MarshalMap(company)
	if _, err := db.PutItem(ctx, &dynamodb.PutItemInput{TableName: aws.String(tableName), Item: companyItem}); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": "could not create company"})
	}

	// Create user
	user := User{
		PK:           userPK,
		CompanyID:    companyID,
		Email:        req.Email,
		PasswordHash: string(hash),
		Role:         "admin",
		CreatedAt:    time.Now().UTC().Format(time.RFC3339),
	}
	userItem, _ := attributevalue.MarshalMap(user)
	if _, err := db.PutItem(ctx, &dynamodb.PutItemInput{TableName: aws.String(tableName), Item: userItem}); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": "could not create user"})
	}

	token := makeToken(req.Email, companyID)
	return respond(http.StatusCreated, map[string]string{"token": token})
}

// ── Login ─────────────────────────────────────────────────────────────────────

type loginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func login(ctx context.Context, body string) (events.APIGatewayV2HTTPResponse, error) {
	var req loginRequest
	if err := json.Unmarshal([]byte(body), &req); err != nil {
		return respond(http.StatusBadRequest, map[string]string{"error": "invalid body"})
	}

	// Fetch user
	out, err := db.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(tableName),
		Key:       map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: "user#" + req.Email}},
	})
	if err != nil || out.Item == nil {
		return respond(http.StatusUnauthorized, map[string]string{"error": "invalid credentials"})
	}

	var user User
	if err := attributevalue.UnmarshalMap(out.Item, &user); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": "db error"})
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		return respond(http.StatusUnauthorized, map[string]string{"error": "invalid credentials"})
	}

	token := makeToken(user.Email, user.CompanyID)
	return respond(http.StatusOK, map[string]string{"token": token})
}

// ── Main handler ──────────────────────────────────────────────────────────────

func handler(ctx context.Context, req events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error) {
	if req.RequestContext.HTTP.Method != http.MethodPost {
		return respond(http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
	}
	path := req.RequestContext.HTTP.Path
	switch {
	case strings.HasSuffix(path, "/auth/register"):
		return register(ctx, req.Body)
	case strings.HasSuffix(path, "/auth/login"):
		return login(ctx, req.Body)
	default:
		return respond(http.StatusNotFound, map[string]string{"error": "not found"})
	}
}

func main() {
	lambda.Start(handler)
}
