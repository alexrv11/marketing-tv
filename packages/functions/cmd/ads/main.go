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
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/google/uuid"
	"github.com/ventulab/marketing-tv/internal/auth"
)

type Ad struct {
	PK        string `json:"id" dynamodbav:"pk"`
	CompanyID string `json:"companyId,omitempty" dynamodbav:"companyId,omitempty"`
	Title     string `json:"title" dynamodbav:"title"`
	Type      string `json:"type" dynamodbav:"type"`
	Side      string `json:"side" dynamodbav:"side"`
	Content   string `json:"content,omitempty" dynamodbav:"content,omitempty"`
	ImageKey  string `json:"imageKey,omitempty" dynamodbav:"imageKey,omitempty"`
	ImageURL  string `json:"imageUrl,omitempty" dynamodbav:"-"`
	Status    string `json:"status" dynamodbav:"status"`
	CreatedAt string `json:"createdAt" dynamodbav:"createdAt"`
}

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
	cfg, _ := config.LoadDefaultConfig(context.Background())
	db = dynamodb.NewFromConfig(cfg)
	s3Client = s3.NewFromConfig(cfg)
	presigner = s3.NewPresignClient(s3Client)
}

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

func attachImageURLs(ctx context.Context, ads []Ad) {
	for i, ad := range ads {
		if ad.Type == "image" && ad.ImageKey != "" {
			req, _ := presigner.PresignGetObject(ctx, &s3.GetObjectInput{
				Bucket: aws.String(bucketName),
				Key:    aws.String(ad.ImageKey),
			}, func(o *s3.PresignOptions) { o.Expires = 1 * time.Hour })
			ads[i].ImageURL = req.URL
		}
	}
}

// listAds returns all ads — public, used by the home page display.
func listAds(ctx context.Context) (events.APIGatewayV2HTTPResponse, error) {
	out, err := db.Scan(ctx, &dynamodb.ScanInput{
		TableName:        aws.String(tableName),
		FilterExpression: aws.String("attribute_exists(#side)"),
		ExpressionAttributeNames: map[string]string{"#side": "side"},
	})
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	var ads []Ad
	if err := attributevalue.UnmarshalListOfMaps(out.Items, &ads); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	attachImageURLs(ctx, ads)
	return respond(http.StatusOK, ads)
}

// listMyAds returns only the authenticated company's ads — used by the admin panel.
func listMyAds(ctx context.Context, authHeader string) (events.APIGatewayV2HTTPResponse, error) {
	token := auth.BearerToken(authHeader)
	payload, ok := auth.ParseToken(token, jwtSecret)
	if !ok {
		return respond(http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
	}
	out, err := db.Scan(ctx, &dynamodb.ScanInput{
		TableName:        aws.String(tableName),
		FilterExpression: aws.String("attribute_exists(#side) AND (companyId = :cid OR attribute_not_exists(companyId))"),
		ExpressionAttributeNames: map[string]string{"#side": "side"},
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":cid": &types.AttributeValueMemberS{Value: payload.CompanyID},
		},
	})
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	var ads []Ad
	if err := attributevalue.UnmarshalListOfMaps(out.Items, &ads); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	attachImageURLs(ctx, ads)
	return respond(http.StatusOK, ads)
}

func createAd(ctx context.Context, body, authHeader string) (events.APIGatewayV2HTTPResponse, error) {
	token := auth.BearerToken(authHeader)
	payload, ok := auth.ParseToken(token, jwtSecret)
	if !ok {
		return respond(http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
	}

	var input Ad
	if err := json.Unmarshal([]byte(body), &input); err != nil {
		return respond(http.StatusBadRequest, map[string]string{"error": "invalid body"})
	}
	input.PK = uuid.New().String()
	input.CompanyID = payload.CompanyID
	input.Status = "active"
	input.CreatedAt = time.Now().UTC().Format(time.RFC3339)

	item, err := attributevalue.MarshalMap(input)
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	if _, err := db.PutItem(ctx, &dynamodb.PutItemInput{TableName: aws.String(tableName), Item: item}); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	return respond(http.StatusCreated, input)
}

func getAd(ctx context.Context, id string) (events.APIGatewayV2HTTPResponse, error) {
	out, err := db.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(tableName),
		Key:       map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: id}},
	})
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	if out.Item == nil {
		return respond(http.StatusNotFound, map[string]string{"error": "not found"})
	}
	var ad Ad
	if err := attributevalue.UnmarshalMap(out.Item, &ad); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	if ad.Type == "image" && ad.ImageKey != "" {
		req, _ := presigner.PresignGetObject(ctx, &s3.GetObjectInput{
			Bucket: aws.String(bucketName),
			Key:    aws.String(ad.ImageKey),
		}, func(o *s3.PresignOptions) { o.Expires = 1 * time.Hour })
		ad.ImageURL = req.URL
	}
	return respond(http.StatusOK, ad)
}

func deleteAd(ctx context.Context, id, authHeader string) (events.APIGatewayV2HTTPResponse, error) {
	token := auth.BearerToken(authHeader)
	payload, ok := auth.ParseToken(token, jwtSecret)
	if !ok {
		return respond(http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
	}

	// Verify ownership before deleting
	out, err := db.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(tableName),
		Key:       map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: id}},
	})
	if err != nil || out.Item == nil {
		return respond(http.StatusNotFound, map[string]string{"error": "not found"})
	}
	var ad Ad
	attributevalue.UnmarshalMap(out.Item, &ad)
	if ad.CompanyID != payload.CompanyID {
		return respond(http.StatusForbidden, map[string]string{"error": "forbidden"})
	}

	if _, err := db.DeleteItem(ctx, &dynamodb.DeleteItemInput{
		TableName: aws.String(tableName),
		Key:       map[string]types.AttributeValue{"pk": &types.AttributeValueMemberS{Value: id}},
	}); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	return respond(http.StatusOK, map[string]string{"message": "deleted"})
}

func handler(ctx context.Context, req events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error) {
	method := req.RequestContext.HTTP.Method
	path := req.RawPath
	authHeader := req.Headers["authorization"]

	// Company-scoped admin listing: GET /api/v1/my/ads
	if method == http.MethodGet && strings.HasSuffix(path, "/my/ads") {
		return listMyAds(ctx, authHeader)
	}

	parts := strings.Split(strings.TrimPrefix(path, "/api/v1/ads"), "/")
	id := ""
	if len(parts) > 1 {
		id = parts[1]
	}

	switch {
	case method == http.MethodGet && id == "":
		return listAds(ctx)
	case method == http.MethodPost && id == "":
		return createAd(ctx, req.Body, authHeader)
	case method == http.MethodGet && id != "":
		return getAd(ctx, id)
	case method == http.MethodDelete && id != "":
		return deleteAd(ctx, id, authHeader)
	default:
		return respond(http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
	}
}

func main() {
	lambda.Start(handler)
}
