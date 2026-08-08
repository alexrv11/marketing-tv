import { StackContext, Api, use } from "sst/constructs";
import { Storage } from "./Storage";

export function API({ stack, app }: StackContext) {
  const { table, bucket } = use(Storage);
  const isProd = app.stage === "prod";

  const api = new Api(stack, "Api", {
    ...(isProd && {
      customDomain: {
        domainName: "api.tv.ventulab.com",
        hostedZone: "ventulab.com",
      },
    }),
    defaults: {
      function: {
        runtime: "go1.x",
        timeout: 30,
        environment: {
          TABLE_NAME: table.tableName,
          BUCKET_NAME: bucket.bucketName,
          REGION: stack.region,
          JWT_SECRET: process.env.JWT_SECRET ?? "change-me-in-production",
        },
        permissions: [table, bucket],
      },
    },
    routes: {
      "GET /health":                 "packages/functions/cmd/health",
      "GET /api/v1/ads":             "packages/functions/cmd/ads",
      "GET /api/v1/my/ads":          "packages/functions/cmd/ads",
      "GET /api/v1/groups":          "packages/functions/cmd/groups",
      "GET /api/v1/my/groups":       "packages/functions/cmd/groups",
      "POST /api/v1/groups":         "packages/functions/cmd/groups",
      "DELETE /api/v1/groups/{id}":  "packages/functions/cmd/groups",
      "POST /api/v1/ads":            "packages/functions/cmd/ads",
      "GET /api/v1/ads/{id}":        "packages/functions/cmd/ads",
      "DELETE /api/v1/ads/{id}":     "packages/functions/cmd/ads",
      "POST /api/v1/upload":         "packages/functions/cmd/upload",
      "GET /api/v1/settings":        "packages/functions/cmd/settings",
      "PUT /api/v1/settings":        "packages/functions/cmd/settings",
      "POST /api/v1/auth/register": {
        function: {
          handler: "packages/functions/cmd/auth",
          runtime: "go1.x",
          timeout: 15,
          environment: {
            TABLE_NAME:      table.tableName,
            INVITATION_CODE: process.env.INVITATION_CODE ?? "",
            JWT_SECRET:      process.env.JWT_SECRET      ?? "change-me-in-production",
          },
          permissions: [table],
        },
      },
      "POST /api/v1/auth/login": {
        function: {
          handler: "packages/functions/cmd/auth",
          runtime: "go1.x",
          timeout: 15,
          environment: {
            TABLE_NAME: table.tableName,
            JWT_SECRET: process.env.JWT_SECRET ?? "change-me-in-production",
          },
          permissions: [table],
        },
      },
    },
  });

  stack.addOutputs({
    ApiEndpoint: api.url,
    ...(isProd && { ApiCustomDomain: api.customDomainUrl }),
  });

  return { api };
}
