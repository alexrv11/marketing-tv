package main

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"time"

	"github.com/aws/aws-lambda-go/events"
	"github.com/aws/aws-lambda-go/lambda"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/google/uuid"
)

var (
	bucketName string
	presigner  *s3.PresignClient
)

func init() {
	bucketName = os.Getenv("BUCKET_NAME")
	cfg, _ := config.LoadDefaultConfig(context.Background())
	presigner = s3.NewPresignClient(s3.NewFromConfig(cfg))
}

type UploadRequest struct {
	Filename    string `json:"filename"`
	ContentType string `json:"contentType"`
}

type UploadResponse struct {
	UploadURL string `json:"uploadUrl"`
	Key       string `json:"key"`
}

func handler(ctx context.Context, req events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error) {
	headers := map[string]string{
		"Content-Type":                "application/json",
		"Access-Control-Allow-Origin": "*",
	}

	var input UploadRequest
	if err := json.Unmarshal([]byte(req.Body), &input); err != nil || input.ContentType == "" {
		b, _ := json.Marshal(map[string]string{"error": "filename and contentType required"})
		return events.APIGatewayV2HTTPResponse{StatusCode: http.StatusBadRequest, Headers: headers, Body: string(b)}, nil
	}

	key := "ads/" + uuid.New().String() + "/" + input.Filename

	presigned, err := presigner.PresignPutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(bucketName),
		Key:         aws.String(key),
		ContentType: aws.String(input.ContentType),
	}, func(o *s3.PresignOptions) {
		o.Expires = 15 * time.Minute
	})
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		return events.APIGatewayV2HTTPResponse{StatusCode: http.StatusInternalServerError, Headers: headers, Body: string(b)}, nil
	}

	b, _ := json.Marshal(UploadResponse{UploadURL: presigned.URL, Key: key})
	return events.APIGatewayV2HTTPResponse{StatusCode: http.StatusOK, Headers: headers, Body: string(b)}, nil
}

func main() {
	lambda.Start(handler)
}
