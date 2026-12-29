moved {
  from = aws_apigatewayv2_api.api_gateway
  to   = module.notebook.aws_apigatewayv2_api.api_gateway
}

moved {
  from = aws_apigatewayv2_authorizer.cognito
  to   = module.notebook.aws_apigatewayv2_authorizer.cognito
}

moved {
  from = aws_apigatewayv2_integration.notebook
  to   = module.notebook.aws_apigatewayv2_integration.notebook
}

moved {
  from = aws_apigatewayv2_route.notebook
  to   = module.notebook.aws_apigatewayv2_route.notebook
}

moved {
  from = aws_apigatewayv2_stage.default
  to   = module.notebook.aws_apigatewayv2_stage.default
}

moved {
  from = aws_cloudwatch_log_group.notebook
  to   = module.notebook.aws_cloudwatch_log_group.notebook
}

moved {
  from = aws_cognito_user_pool.notebook
  to   = module.notebook.aws_cognito_user_pool.notebook
}

moved {
  from = aws_cognito_user_pool_client.notebook
  to   = module.notebook.aws_cognito_user_pool_client.notebook
}

moved {
  from = aws_iam_role.notebook
  to   = module.notebook.aws_iam_role.notebook
}

moved {
  from = aws_iam_role_policy.notebook
  to   = module.notebook.aws_iam_role_policy.notebook
}

moved {
  from = aws_lambda_function.notebook
  to   = module.notebook.aws_lambda_function.notebook
}

moved {
  from = aws_lambda_permission.notebook
  to   = module.notebook.aws_lambda_permission.notebook
}

moved {
  from = aws_s3_bucket.guitar-notes-bucket
  to   = module.notebook.aws_s3_bucket.guitar-notes-bucket
}

moved {
  from = aws_cognito_identity_provider.google
  to   = module.notebook.aws_cognito_identity_provider.google
}
