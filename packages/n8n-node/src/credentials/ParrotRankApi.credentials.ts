export interface ParrotRankCredentialsData {
  baseUrl: string;
  apiKey: string;
}

export class ParrotRankApi {
  name = "parrotRankApi";
  displayName = "ParrotRank API";
  documentationUrl = "https://parrotrank.com/docs/n8n";

  properties = [
    {
      displayName: "Base URL",
      name: "baseUrl",
      type: "string",
      default: "https://api.parrotrank.com",
      description:
        "ParrotRank Cloud API URL or your self-hosted Docker API URL (e.g. http://localhost:4000)",
    },
    {
      displayName: "API Key",
      name: "apiKey",
      type: "string",
      typeOptions: { password: true },
      default: "",
      required: true,
      description:
        "Workspace API Key (pr_live_...) generated in ParrotRank -> Settings -> BYOK & Agent Keys",
    },
  ];

  authenticate = {
    type: "generic",
    properties: {
      headers: {
        Authorization: "=Bearer {{$credentials.apiKey}}",
      },
    },
  };

  test = {
    request: {
      baseURL: "={{$credentials.baseUrl}}",
      url: "/v1/workspaces",
      method: "GET",
    },
  };
}
