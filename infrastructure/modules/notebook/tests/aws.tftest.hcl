mock_provider "aws" {}
mock_provider "archive" {}

run "email_only" {
  command = plan
  assert {
    condition     = output.cloud_config.oauthOrigin == null && length(aws_cognito_user_pool_domain.notebook) == 0
    error_message = "Google login must be disabled by default."
  }
  assert {
    condition     = length(aws_apigatewayv2_route.notebook) == 2 && alltrue([for route in aws_apigatewayv2_route.notebook : route.authorization_type == "JWT"])
    error_message = "Both notebook routes require JWT authentication."
  }
}

run "google" {
  command = plan
  variables {
    google_oauth     = { client_id = "example", client_secret = "placeholder" }
    frontend_origins = ["https://notes.example.org"]
  }
  assert {
    condition     = length(aws_cognito_user_pool_domain.notebook) == 1 && contains(aws_cognito_user_pool_client.notebook.callback_urls, "https://notes.example.org/")
    error_message = "Enable a Cognito domain with the frontend callback."
  }
}

run "floci" {
  command = plan
  variables {
    floci_endpoint = "http://127.0.0.1:4566"
    google_oauth   = { client_id = "example", client_secret = "placeholder" }
  }
  assert {
    condition     = output.cloud_config.oauthOrigin == var.floci_endpoint && length(aws_cognito_user_pool_domain.notebook) == 0 && aws_s3_bucket.guitar-notes-bucket.bucket == "guitar-notes-bucket"
    error_message = "Floci must use its own login endpoint and local bucket."
  }
}
