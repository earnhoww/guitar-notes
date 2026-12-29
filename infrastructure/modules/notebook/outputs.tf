output "session_endpoint" {
  value = aws_apigatewayv2_api.session.api_endpoint
}

output "cloud_config" {
  value = {
    sessionUrl  = local.use_floci ? "${var.floci_endpoint}/_aws/execute-api/${aws_apigatewayv2_api.session.id}/$default/auth/session" : "${aws_apigatewayv2_api.session.api_endpoint}/auth/session"
    notebookUrl = local.use_floci ? "${var.floci_endpoint}/_aws/execute-api/${aws_apigatewayv2_api.api_gateway.id}/$default/notebook" : "${aws_apigatewayv2_api.api_gateway.api_endpoint}/notebook"
    clientId    = aws_cognito_user_pool_client.notebook.id
    region      = var.aws_region
    oauthOrigin = !local.google_enabled ? null : local.use_floci ? var.floci_endpoint : "https://${aws_cognito_user_pool_domain.notebook[0].domain}.auth.${var.aws_region}.amazoncognito.com"
  }
}

output "frontend_origins" {
  value = var.frontend_origins
}

output "user_pool_id" {
  value = aws_cognito_user_pool.notebook.id
}

output "user_pool_client_id" {
  value = aws_cognito_user_pool_client.notebook.id
}

output "notebook_bucket" {
  value = local.notebook_bucket.id
}
