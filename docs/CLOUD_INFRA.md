### Lambda + API Gateway

The TypeScript Lambda handles HTTP API payload format 2.0 for `GET /notebook` and `PUT /notebook`. It uses the `sub` from API Gateway's verified Cognito access-token claims to choose `notebooks/<sub>.json` in S3. Connect both routes to the Lambda with a Cognito JWT authorizer when setting up API Gateway. For a separate frontend origin, allow `Authorization`, `Content-Type`, `If-Match`, and `If-None-Match` in CORS and expose `ETag`.

- `GET` returns the saved notebook and its `ETag`, or `404` before the first save.
- The first `PUT` sends `If-None-Match: *`. Subsequent saves send `If-Match` with the quoted ETag from the last successful read or write.
- A successful write returns the new `ETag`. On `412` or `409`, fetch the current cloud version and preserve the local draft for the user to resolve.
- The Lambda accepts notebook bodies up to 2 MiB to leave room for the Lambda request and response envelopes.

Build the handler and provision it from the repository root with Floci running.

```powershell
npm run build:backend
terraform -chdir=infrastructure init
terraform -chdir=infrastructure plan
terraform -chdir=infrastructure apply
```

Terraform packages `backend/dist/notebook.mjs` as a ZIP and deploys `guitar-notes-notebook`. You can invoke it directly in Floci with a local test event before API Gateway is configured. Floci needs access to its Docker daemon to [start the Lambda runtime](https://floci.io/floci/services/lambda/#docker-socket-requirement).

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
