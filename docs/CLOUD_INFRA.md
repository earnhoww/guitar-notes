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
```

The gateway test reads `notebook_url`, `user_pool_id`, and `user_pool_client_id` from Terraform. It checks unauthenticated requests and browser preflight, signs in a temporary Cognito user, then saves and retrieves a notebook over HTTP. It removes the test user and notebook afterward.

The [local JWT issuer setting](https://floci.io/floci/services/api-gateway/#jwt-issuer-network-policy) lets API Gateway fetch Cognito's signing keys at `http://127.0.0.1:4566` inside Floci. Keep this setting local to the loopback-bound emulator. Lambda runs in a separate container and reaches S3 at `http://floci:4566` over the Compose network.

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
