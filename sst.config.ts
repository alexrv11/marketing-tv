import { SSTConfig } from "sst";
import { Storage } from "./stacks/Storage";
import { API } from "./stacks/API";
import { Web } from "./stacks/Web";

export default {
  config(_input) {
    return {
      name: "marketing-tv",
      region: "us-east-1",
      profile: process.env.AWS_PROFILE || "alex-dev",
    };
  },
  stacks(app) {
    // Remove all resources when not in prod
    if (app.stage !== "prod") {
      app.setDefaultRemovalPolicy("destroy");
    }

    app.stack(Storage).stack(API).stack(Web);
  },
} satisfies SSTConfig;
