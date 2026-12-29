### Lambda + API Gateway

Terraform creates an HTTP API with a Cognito JWT authorizer on `GET /notebook` and `PUT /notebook`. Both routes invoke the same Lambda using payload format 2.0. The handler checks that the token is an access token and uses its `sub` to choose `notebooks/<sub>.json` in S3. CORS allows the local Vite and Docker origins on ports 5173 and 8080 and exposes `ETag` to the browser.

- `GET` returns the saved notebook and its `ETag`, or `404` before the first save.
- The first `PUT` sends `If-None-Match: *`. Subsequent saves send `If-Match` with the quoted ETag from the last successful read or write.
- A successful write returns the new `ETag`. On `412` or `409`, fetch the current cloud version and preserve the local draft for the user to resolve.
- The Lambda accepts notebook bodies up to 2 MiB to leave room for the Lambda request and response envelopes.

Run these commands from the repository root. Back up any local S3 data before recreating Floci because the emulator can lose in-memory resources on restart.

```powershell
docker compose up -d floci floci-ui
npm run build:backend
terraform -chdir=infrastructure init
terraform -chdir=infrastructure plan
terraform -chdir=infrastructure apply
terraform -chdir=infrastructure output
npm run test:gateway
npm run cloud:configure
docker compose up -d --build --no-deps guitar-notes
```

The gateway test reads `notebook_url`, `user_pool_id`, and `user_pool_client_id` from Terraform. It checks unauthenticated requests and browser preflight, signs in a temporary Cognito user, then saves and retrieves a notebook over HTTP. It removes the test user and notebook afterward.

The [local JWT issuer setting](https://floci.io/floci/services/api-gateway/#jwt-issuer-network-policy) lets API Gateway fetch Cognito's signing keys at `http://127.0.0.1:4566` inside Floci. Keep this setting local to the loopback-bound emulator. Lambda runs in a separate container and reaches S3 at `http://floci:4566` over the Compose network.

### Frontend connection

`npm run cloud:configure` reads the notebook URL, public Cognito app client ID and Google sign-in flag from Terraform and writes the ignored file `public/cloud.json`. Run it again when Terraform replaces the API or client or changes Google sign-in. Refresh Vite or rebuild the frontend container afterward. If overriding the generated config with `VITE_NOTEBOOK_URL` and `VITE_COGNITO_CLIENT_ID` in `.env.local`, set `VITE_GOOGLE_ENABLED=true` to enable the button. Never put secrets in these browser settings.

Open [the Docker frontend](http://localhost:8080) or run `npm run dev` and open [Vite](http://localhost:5173). Use these exact origins for gateway CORS. The browser calls API Gateway directly. Vite and Nginx proxy only sign-up, confirmation, sign-in, refresh and token revocation through `/cognito/` to Floci. For this local deployment, keep Floci and the browser on the same computer.

The frontend keeps access tokens in memory. It uses tab-scoped session storage for the refresh token and pending drafts, with draft keys scoped to the Cognito client and user. It waits 600 ms after editing, then uploads the notebook using its last ETag. If a save fails, keep the tab open and retry or export your draft. Floci is a development emulator and can lose its state on restart. Keep JSON backups of important ideas.

### Google sign-in

This optional setup uses a real Google account with [Floci's emulated Cognito](https://floci.io/floci/services/cognito/#google-sign-in). Use a dedicated development client and keep the emulator bound to loopback. Its admin APIs and local Terraform state can expose the client secret.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), select or create a project. Set up branding and audience. For an external app in testing, add your Google account as a test user. Use the basic OpenID, email and profile scopes.
2. Create an OAuth client of type **Web application**. Under **Authorized redirect URIs**, add exactly `http://127.0.0.1:4566/cognito-idp/oauth2/idpresponse`. Google returns to Floci here. Cognito sends a separate code to `http://localhost:5173/` or `http://localhost:8080/`. [Google's redirect URI rules](https://developers.google.com/identity/protocols/oauth2/web-server#uri-validation) allow HTTP for loopback development.
3. Create `infrastructure/google.auto.tfvars` on your machine with the following values. Git ignores this file. Keep the secret out of chat, Vite variables, browser code and commits. Terraform marks the input sensitive but stores it in local state.

```hcl
google_oauth = {
  client_id     = "YOUR_CLIENT_ID.apps.googleusercontent.com"
  client_secret = "YOUR_CLIENT_SECRET"
}
```

4. With Floci running and the Lambda built, run these commands from the project root.

```powershell
terraform -chdir=infrastructure plan
terraform -chdir=infrastructure apply
npm run cloud:configure
docker compose up -d --build --no-deps guitar-notes
```

5. Open [Guitar Notes](http://localhost:8080) and choose **Sign in** → **Continue with Google**. You can also refresh your running Vite app. The button stays hidden without configuration.

The browser uses the authorization code flow with PKCE and checks the returned state. It exchanges the code through the same-origin `/cognito-idp/oauth2/token` proxy. The notebook API still receives a Cognito access token. A Google login has its own user ID, even when an existing password account has the same email. To move ideas, export JSON from the original notebook and import it after signing in with Google.

To disable Google, remove the local `google_oauth` setting and repeat step 4. Export your Google notebook first. To retire a secret, revoke it in Google Cloud too.

### Direct Lambda tests

Terraform packages `backend/dist/notebook.mjs` as a ZIP and deploys `guitar-notes-notebook`. Floci needs access to its Docker daemon to [start the Lambda runtime](https://floci.io/floci/services/lambda/#docker-socket-requirement). Run `npm run test:floci` to invoke Lambda directly with simulated claims like these.

```json
{
  "requestContext": {
    "http": { "method": "GET" },
    "authorizer": { "jwt": { "claims": { "sub": "local-test-user", "token_use": "access" } } }
  }
}
```

The first `GET` for `local-test-user` should return `404`. To create the notebook, change the method to `PUT` and add `"headers": { "if-none-match": "*" }` and `"body": "{\"version\":2,\"ideas\":[]}"` to the event. A successful create returns `201` and an ETag.

### S3 
- S3 to store JSON notebooks of users
    - Standard tier
- Serve `/dist` frontend on S3 static hosting. 

### DynamoDB 
- userID from Cognito


## Terraform Notes
`infrastructure\provider.tf`
- the endpoints not specified in this file will use the default AWS ones. 
- commands: `terraform init`, `terraform plan`, `terraform apply`
- `.terraform.lock.hcl` is like the version number/version control.
