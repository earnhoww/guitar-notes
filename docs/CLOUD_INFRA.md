# Notebook environments

Both Terraform roots use `infrastructure/modules/notebook`. Each environment has its own provider, lock file and local Terraform state. Run Terraform inside the selected root using the commands below. Use Node.js 24 and Terraform 1.7+.

## Local development

Docker Compose starts only the frontend by default. The `local` profile adds Floci and its UI. Floci mounts the Docker socket to run Lambda. Use it only on a trusted development machine. Export important notebooks before recreating the emulator.

```powershell
npm ci
docker compose --profile local up -d floci floci-ui
npm run build:backend
terraform -chdir=infrastructure/environments/local init
terraform -chdir=infrastructure/environments/local plan
terraform -chdir=infrastructure/environments/local apply
npm run test:floci
npm run cloud:configure -- local
docker compose --profile local up -d --build
```

Open [localhost:8080](http://localhost:8080) or run `npm run dev` for [localhost:5173](http://localhost:5173). Register with a test username and password and enter `123456`. Vite and Nginx proxy local Cognito requests to Floci. To stop the emulator, run `docker compose --profile local stop floci floci-ui`.

For an existing Floci installation, back up the original state and copy the verified Floci state to `infrastructure/environments/local/terraform.tfstate` before the first plan, only if the destination is empty. The moved blocks retain the resource IDs. Check the plan for replacements.

## AWS deployment

CloudFront serves the public HTTPS site from a private S3 bucket. A separate private bucket holds user notebooks. AWS usage can incur charges. Self-service email registration is open to anyone who can reach Cognito.

Use AWS CLI v2 and an authenticated profile. The default region is `us-east-1`. To change it, set `aws_region` in `infrastructure/environments/aws/terraform.tfvars` before deploying. Terraform adds the CloudFront origin to API Gateway CORS and optional Google login callbacks automatically. Set `frontend_origins = []` to omit both default localhost origins.

See the [deployment policy drafts and review steps](../infrastructure/iam/README.md) for the existing Singapore backend and frontend rollout. A fresh account also needs bootstrap permissions. Review the plan and bucket policy before applying.

If switching from Floci, export important notebooks first. The AWS state lives in `infrastructure/environments/aws/terraform.tfstate`. Protect state and backups, which can contain secrets. Existing emulator users and notebooks do not transfer automatically. Create a new account and import your JSON backup.

Run from the repository root in PowerShell. Omit the first line for the default profile.

```powershell
$env:AWS_PROFILE = "your-profile"
npm ci
npm run build:backend
terraform -chdir=infrastructure/environments/aws init
terraform -chdir=infrastructure/environments/aws validate
terraform -chdir=infrastructure/environments/aws test
terraform -chdir=infrastructure/environments/aws plan
terraform -chdir=infrastructure/environments/aws apply
npm run deploy:frontend
terraform -chdir=infrastructure/environments/aws output -raw frontend_url
```

Open the printed URL. For frontend changes, repeat `npm run deploy:frontend`. Use `npm run deploy:frontend -- --dry-run` to build with the deployed backend settings without uploading. Before publishing, the script sends a cookie-free refresh to the public site. A healthy session endpoint returns HTTP 401 and an empty JSON object. A 404 indicates a missing route or incomplete deployment. The script updates `dist/cloud.json` and leaves local development settings untouched. It uploads hashed assets before HTML and keeps old hashes for existing tabs. The bucket must be emptied before destroying it. Rebuild the Lambda before applying backend changes and republish the frontend if endpoints or login settings change.

To use the AWS backend locally, run `npm run cloud:configure -- aws`, then `docker compose up -d --build` or `npm run dev`. The ignored `public/cloud.json` contains only public Terraform outputs. Keep AWS credentials and OAuth secrets out of the frontend.

## Persistent sessions

Rebuild the Lambda and apply Terraform before publishing this frontend. The change creates a session HTTP API and updates the CloudFront distribution, Lambda and Cognito app client. The deployment identity needs permission to create and manage the additional API, routes, stage, integration and Lambda invocation permission. Refresh local settings with `npm run cloud:configure -- local` or `npm run cloud:configure -- aws`, then restart Vite or rebuild the frontend container. Existing users need to sign in once after upgrading.

CloudFront routes `POST /auth/session` to the session API without caching. Vite and Nginx proxy the same path using the generated `sessionUrl`. For Vite environment overrides, also set `VITE_SESSION_URL` to this Terraform output. Use localhost for development. The backend checks the frontend origin, client ID, JSON content type and a custom request header. The session API does not enable cross-origin requests.

The Lambda exchanges passwords or Google authorization codes with Cognito. Only a short-lived access token and display information return in JSON. The host-only refresh cookie uses `HttpOnly`, `SameSite=Lax`, `Path=/auth` and a fixed 30-day lifetime. It uses `Secure` except in the local Floci emulator. Refreshing never extends the cookie. Keep Cognito refresh token rotation disabled with this implementation. Sign-out clears the cookie and attempts Cognito revocation. Already issued access tokens in other open tabs can remain usable until expiry. Do not log session request bodies, cookies or response headers.

## Verify

Run `terraform -chdir=infrastructure/modules/notebook init` and `terraform -chdir=infrastructure/modules/notebook test` to test both configurations with mocked providers. After deployment, run `npm run test:gateway` with AWS credentials permitted to administer test users in the pool and delete the temporary S3 object. This live test checks authorization, CORS, sign-in, conditional writes and retrieval. It creates a temporary user with email delivery suppressed and attempts cleanup afterward. Verify email delivery separately by registering in the browser.

### Lambda + API Gateway

Terraform creates an HTTP API with a Cognito JWT authorizer on `GET /notebook` and `PUT /notebook`. Both routes invoke the same Lambda using payload format 2.0. The handler checks that the token is an access token and uses its `sub` to choose `notebooks/<sub>.json` in S3. CORS allows the configured frontend origins and exposes `ETag` to the browser.

- `GET` returns the saved notebook and its `ETag`, or `404` before the first save.
- The first `PUT` sends `If-None-Match: *`. Subsequent saves send `If-Match` with the quoted ETag from the last successful read or write.
- A successful write returns the new `ETag`. On `412` or `409`, fetch the current cloud version and preserve the local draft for the user to resolve.
- The Lambda accepts notebook bodies up to 2 MiB to leave room for the Lambda request and response envelopes.

## Google sign-in

Create a web OAuth client in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Supply the credentials in the ignored `infrastructure/environments/aws/google.auto.tfvars` file.

```hcl
google_oauth = {
  client_id     = "YOUR_CLIENT_ID.apps.googleusercontent.com"
  client_secret = "YOUR_CLIENT_SECRET"
}
```

Apply Terraform and run `npm run deploy:frontend`. In Google, register the exact `oauthOrigin` from `dist/cloud.json` followed by `/oauth2/idpresponse`. Cognito redirects back to the configured frontend origin with a trailing slash. Choose **Continue with Google**. The app uses authorization code flow with PKCE. Google and password accounts have separate notebooks even with the same email. Export your Google notebook before disabling federation.

For Floci, use a separate Google client, place the credentials in `infrastructure/environments/local/google.auto.tfvars` and register `http://127.0.0.1:4566/cognito-idp/oauth2/idpresponse`. Repeat the local apply, configuration and frontend build steps.
