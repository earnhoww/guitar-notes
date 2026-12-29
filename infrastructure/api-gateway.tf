resource "aws_apigatewayv2_api" "api_gateway" {
  name          = "guitar-notes-api"
  protocol_type = "HTTP"

  cors_configuration {
    allow_origins  = ["http://localhost:5173", "http://localhost:8080"]
    allow_methods  = ["GET", "PUT"]
    allow_headers  = ["Authorization", "Content-Type", "If-Match", "If-None-Match"]
    expose_headers = ["ETag"]
  }
}

resource "aws_apigatewayv2_integration" "notebook" {
  api_id                 = aws_apigatewayv2_api.api_gateway.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.notebook.invoke_arn
  integration_method     = "POST"
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_authorizer" "cognito" {
  api_id           = aws_apigatewayv2_api.api_gateway.id
  name             = "guitar-notes-cognito"
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.Authorization"]

  jwt_configuration {
    # Must match Cognito's issuer, including the host in FLOCI_BASE_URL.
    issuer   = "${local.floci_endpoint}/${aws_cognito_user_pool.notebook.id}"
    audience = [aws_cognito_user_pool_client.notebook.id]
  }
}

resource "aws_apigatewayv2_route" "notebook" {
  for_each = toset(["GET", "PUT"])

  api_id             = aws_apigatewayv2_api.api_gateway.id
  route_key          = "${each.key} /notebook"
  target             = "integrations/${aws_apigatewayv2_integration.notebook.id}"
  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.api_gateway.id
  name        = "$default"
  auto_deploy = true
}

# The local provider skips account discovery, so execution_arn lacks its account ID.
data "aws_caller_identity" "current" {}

resource "aws_lambda_permission" "notebook" {
  statement_id  = "AllowNotebookApi"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.notebook.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "arn:aws:execute-api:${aws_apigatewayv2_api.api_gateway.region}:${data.aws_caller_identity.current.account_id}:${aws_apigatewayv2_api.api_gateway.id}/$default/*/notebook"
}

output "notebook_url" {
  value = "${local.floci_endpoint}/_aws/execute-api/${aws_apigatewayv2_api.api_gateway.id}/$default/notebook"
}
