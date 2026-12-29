resource "aws_cognito_user_pool" "notebook" {
  name = "guitar-notes"
}

resource "aws_cognito_user_pool_client" "notebook" {
  name                = "guitar-notes-web"
  user_pool_id        = aws_cognito_user_pool.notebook.id
  generate_secret     = false
  explicit_auth_flows = ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]
}

output "user_pool_id" {
  value = aws_cognito_user_pool.notebook.id
}

output "user_pool_client_id" {
  value = aws_cognito_user_pool_client.notebook.id
}
