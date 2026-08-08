package main

import (
	"context"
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
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/google/uuid"
	"github.com/ventulab/marketing-tv/internal/auth"
)

var (
	tableName  string
	bucketName string
	jwtSecret  string
	db         *dynamodb.Client
	s3Client   *s3.Client
	presigner  *s3.PresignClient
)

func init() {
	tableName = os.Getenv("TABLE_NAME")
	bucketName = os.Getenv("BUCKET_NAME")
	jwtSecret = os.Getenv("JWT_SECRET")
	cfg, _ := awsconfig.LoadDefaultConfig(context.Background())
	db = dynamodb.NewFromConfig(cfg)
	s3Client = s3.NewFromConfig(cfg)
	presigner = s3.NewPresignClient(s3Client)
}

// ── DynamoDB item ─────────────────────────────────────────────────────────────

type Group struct {
	PK          string   `dynamodbav:"pk"`
	CompanyID   string   `dynamodbav:"companyId,omitempty"`
	Title       string   `dynamodbav:"title"`
	Description string   `dynamodbav:"description"`
	ImageKeys   []string `dynamodbav:"imageKeys"`
	Status      string   `dynamodbav:"status"`
	CreatedAt   string   `dynamodbav:"createdAt"`
}

type GroupResponse struct {
	ID          string   `json:"id"`
	CompanyID   string   `json:"companyId,omitempty"`
	Title       string   `json:"title"`
	Description string   `json:"description"`
	ImageURLs   []string `json:"imageUrls"`
	Status      string   `json:"status"`
	CreatedAt   string   `json:"createdAt"`
}

// ── Helpers ───────────────────────────────────────────────────────────────────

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

func toResponse(ctx context.Context, g Group) GroupResponse {
	urls := make([]string, 0, len(g.ImageKeys))
	for _, key := range g.ImageKeys {
		req, err := presigner.PresignGetObject(ctx, &s3.GetObjectInput{
			Bucket: aws.String(bucketName),
			Key:    aws.String(key),
		}, func(o *s3.PresignOptions) { o.Expires = 1 * time.Hour })
		if err == nil {
			urls = append(urls, req.URL)
		}
	}
	return GroupResponse{
		ID:          strings.TrimPrefix(g.PK, "group#"),
		CompanyID:   g.CompanyID,
		Title:       g.Title,
		Description: g.Description,
		ImageURLs:   urls,
		Status:      g.Status,
		CreatedAt:   g.CreatedAt,
	}
}

func scanGroups(ctx context.Context, filterExpr string, exprValues map[string]types.AttributeValue) ([]GroupResponse, error) {
	input := &dynamodb.ScanInput{
		TableName:        aws.String(tableName),
		FilterExpression: aws.String(filterExpr),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":pfx": &types.AttributeValueMemberS{Value: "group#"},
		},
	}
	for k, v := range exprValues {
		input.ExpressionAttributeValues[k] = v
	}
	out, err := db.Scan(ctx, input)
	if err != nil {
		return nil, err
	}
	var groups []Group
	if err := attributevalue.UnmarshalListOfMaps(out.Items, &groups); err != nil {
		return nil, err
	}
	result := make([]GroupResponse, len(groups))
	for i, g := range groups {
		result[i] = toResponse(ctx, g)
	}
	return result, nil
}

// ── Handlers ──────────────────────────────────────────────────────────────────

func listGroups(ctx context.Context) (events.APIGatewayV2HTTPResponse, error) {
	groups, err := scanGroups(ctx, "begins_with(pk, :pfx)", nil)
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	return respond(http.StatusOK, groups)
}

func listMyGroups(ctx context.Context, authHeader string) (events.APIGatewayV2HTTPResponse, error) {
	token := auth.BearerToken(authHeader)
	payload, ok := auth.ParseToken(token, jwtSecret)
	if !ok {
		return respond(http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
	}
	groups, err := scanGroups(ctx,
		"begins_with(pk, :pfx) AND companyId = :cid",
		map[string]types.AttributeValue{
			":cid": &types.AttributeValueMemberS{Value: payload.CompanyID},
		},
	)
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	return respond(http.StatusOK, groups)
}

type createGroupInput struct {
	Title       string   `json:"title"`
	Description string   `json:"description"`
	ImageKeys   []string `json:"imageKeys"`
}

func createGroup(ctx context.Context, body, authHeader string) (events.APIGatewayV2HTTPResponse, error) {
	token := auth.BearerToken(authHeader)
	payload, ok := auth.ParseToken(token, jwtSecret)
	if !ok {
		return respond(http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
	}
	var input createGroupInput
	if err := json.Unmarshal([]byte(body), &input); err != nil {
		return respond(http.StatusBadRequest, map[string]string{"error": "invalid body"})
	}
	if input.Title == "" {
		return respond(http.StatusBadRequest, map[string]string{"error": "title is required"})
	}
	if len(input.ImageKeys) == 0 {
		return respond(http.StatusBadRequest, map[string]string{"error": "at least one image is required"})
	}

	id := uuid.NewString()
	g := Group{
		PK:          "group#" + id,
		CompanyID:   payload.CompanyID,
		Title:       input.Title,
		Description: input.Description,
		ImageKeys:   input.ImageKeys,
		Status:      "active",
		CreatedAt:   time.Now().UTC().Format(time.RFC3339),
	}
	item, err := attributevalue.MarshalMap(g)
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	if _, err := db.PutItem(ctx, &dynamodb.PutItemInput{TableName: aws.String(tableName), Item: item}); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	return respond(http.StatusCreated, toResponse(ctx, g))
}

func deleteGroup(ctx context.Context, id, authHeader string) (events.APIGatewayV2HTTPResponse, error) {
	token := auth.BearerToken(authHeader)
	payload, ok := auth.ParseToken(token, jwtSecret)
	if !ok {
		return respond(http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
	}
	pk := "group#" + id
	out, err := db.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(tableName),
		Key:       map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: pk}},
	})
	if err != nil || out.Item == nil {
		return respond(http.StatusNotFound, map[string]string{"error": "not found"})
	}
	var g Group
	attributevalue.UnmarshalMap(out.Item, &g)
	if g.CompanyID != payload.CompanyID {
		return respond(http.StatusForbidden, map[string]string{"error": "forbidden"})
	}
	if _, err := db.DeleteItem(ctx, &dynamodb.DeleteItemInput{
		TableName: aws.String(tableName),
		Key:       map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: pk}},
	}); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	return respond(http.StatusOK, map[string]string{"message": "deleted"})
}

// ── Router ────────────────────────────────────────────────────────────────────

func handler(ctx context.Context, req events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error) {
	method := req.RequestContext.HTTP.Method
	path := req.RawPath
	authHeader := req.Headers["authorization"]

	// /api/v1/my/groups
	if method == http.MethodGet && strings.HasSuffix(path, "/my/groups") {
		return listMyGroups(ctx, authHeader)
	}

	// Extract id from /api/v1/groups/{id}
	suffix := strings.TrimPrefix(path, "/api/v1/groups")
	parts := strings.Split(suffix, "/")
	id := ""
	if len(parts) > 1 {
		id = parts[1]
	}

	switch {
	case method == http.MethodGet && id == "":
		return listGroups(ctx)
	case method == http.MethodPost && id == "":
		return createGroup(ctx, req.Body, authHeader)
	case method == http.MethodDelete && id != "":
		return deleteGroup(ctx, id, authHeader)
	default:
		return respond(http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
	}
}

func main() {
	lambda.Start(handler)
}
