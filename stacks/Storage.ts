import { StackContext, Table, Bucket } from "sst/constructs";

export function Storage({ stack }: StackContext) {
  const table = new Table(stack, "Ads", {
    fields: {
      pk: "string",
    },
    primaryIndex: { partitionKey: "pk" },
  });

  const bucket = new Bucket(stack, "AdAssets", {
    cors: [
      {
        allowedMethods: ["GET", "PUT", "POST", "HEAD"],
        allowedOrigins: ["*"],
        allowedHeaders: ["*"],
        maxAge: "3000 seconds",
      },
    ],
  });

  stack.addOutputs({
    TableName: table.tableName,
    BucketName: bucket.bucketName,
  });

  return { table, bucket };
}
