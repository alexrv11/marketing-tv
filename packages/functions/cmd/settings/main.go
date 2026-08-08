package main

import (
	"context"
	"encoding/json"
	"net/http"
	"os"

	"github.com/aws/aws-lambda-go/events"
	"github.com/aws/aws-lambda-go/lambda"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

const settingsPK = "settings"

type SideConfig struct {
	Duration     int    `json:"duration" dynamodbav:"duration"`         // ms per ad
	LogoDuration int    `json:"logoDuration" dynamodbav:"logoDuration"` // ms to show logo / poll interval
	BgColor      string `json:"backgroundColor" dynamodbav:"backgroundColor"`
	TextColor    string `json:"textColor" dynamodbav:"textColor"`
}

type Settings struct {
	PK    string     `json:"pk,omitempty" dynamodbav:"pk"`
	Left  SideConfig `json:"left" dynamodbav:"left"`
	Right SideConfig `json:"right" dynamodbav:"right"`
}

var defaultSettings = Settings{
	Left:  SideConfig{Duration: 30000, LogoDuration: 20000, BgColor: "#0f0f0f", TextColor: "#ffffff"},
	Right: SideConfig{Duration: 6000, LogoDuration: 20000, BgColor: "#0f0f0f", TextColor: "#ffffff"},
}

var (
	tableName string
	db        *dynamodb.Client
)

func init() {
	tableName = os.Getenv("TABLE_NAME")
	cfg, _ := config.LoadDefaultConfig(context.Background())
	db = dynamodb.NewFromConfig(cfg)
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

func getSettings(ctx context.Context) (events.APIGatewayV2HTTPResponse, error) {
	out, err := db.GetItem(ctx, &dynamodb.GetItemInput{
		TableName: aws.String(tableName),
		Key: map[string]types.AttributeValue{
			"pk": &types.AttributeValueMemberS{Value: settingsPK},
		},
	})
	if err != nil || out.Item == nil {
		return respond(http.StatusOK, defaultSettings)
	}
	var s Settings
	if err := attributevalue.UnmarshalMap(out.Item, &s); err != nil {
		return respond(http.StatusOK, defaultSettings)
	}
	return respond(http.StatusOK, s)
}

func putSettings(ctx context.Context, body string) (events.APIGatewayV2HTTPResponse, error) {
	var s Settings
	if err := json.Unmarshal([]byte(body), &s); err != nil {
		return respond(http.StatusBadRequest, map[string]string{"error": "invalid body"})
	}
	s.PK = settingsPK

	item, err := attributevalue.MarshalMap(s)
	if err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	if _, err := db.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(tableName),
		Item:      item,
	}); err != nil {
		return respond(http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
	return respond(http.StatusOK, s)
}

func handler(ctx context.Context, req events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error) {
	switch req.RequestContext.HTTP.Method {
	case http.MethodGet:
		return getSettings(ctx)
	case http.MethodPut:
		return putSettings(ctx, req.Body)
	default:
		return respond(http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
	}
}

func main() {
	lambda.Start(handler)
}
