import { StackContext, StaticSite, use } from "sst/constructs";
import { API } from "./API";
import { Storage } from "./Storage";

export function Web({ stack, app }: StackContext) {
  const { api } = use(API);
  const { bucket } = use(Storage);
  const isProd = app.stage === "prod";

  const web = new StaticSite(stack, "Web", {
    path: "packages/web",
    buildCommand: "npm run build",
    buildOutput: "dist",
    ...(isProd && {
      customDomain: {
        domainName: "tv.ventulab.com",
        hostedZone: "ventulab.com",
      },
    }),
    environment: {
      VITE_API_URL: api.customDomainUrl ?? api.url,
      VITE_BUCKET_NAME: bucket.bucketName,
      VITE_STAGE: app.stage,
    },
  });

  stack.addOutputs({
    WebsiteUrl: web.url,
    ...(isProd && { WebsiteCustomDomain: web.customDomainUrl }),
  });
}
