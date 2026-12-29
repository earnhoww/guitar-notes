# A separate same-origin API avoids a cycle between CloudFront and notebook CORS.
resource "aws_apigatewayv2_api" "session" {
  name          = "guitar-notes-session"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "session" {
  api_id                 = aws_apigatewayv2_api.session.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.notebook.invoke_arn
  integration_method     = "POST"
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "session" {
  api_id    = aws_apigatewayv2_api.session.id
  route_key = "POST /auth/session"
  target    = "integrations/${aws_apigatewayv2_integration.session.id}"
}

resource "aws_apigatewayv2_stage" "session" {
  api_id      = aws_apigatewayv2_api.session.id
  name        = "$default"
  auto_deploy = true
}

resource "aws_lambda_permission" "session" {
  statement_id  = "AllowSessionApi"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.notebook.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = local.use_floci ? "arn:aws:execute-api:${var.aws_region}:${data.aws_caller_identity.current[0].account_id}:${aws_apigatewayv2_api.session.id}/$default/POST/auth/session" : "${aws_apigatewayv2_api.session.execution_arn}/$default/POST/auth/session"
}
