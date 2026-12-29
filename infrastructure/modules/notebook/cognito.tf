locals {
  google_enabled = nonsensitive(var.google_oauth != null)
}

resource "aws_cognito_user_pool" "notebook" {
  name                     = "guitar-notes"
  username_attributes      = local.use_floci ? null : ["email"]
  auto_verified_attributes = local.use_floci ? null : ["email"]
  dynamic "username_configuration" {
    for_each = local.use_floci ? [] : [1]
    content { case_sensitive = false }
  }
}

resource "aws_cognito_user_pool_domain" "notebook" {
  count        = local.google_enabled && !local.use_floci ? 1 : 0
  domain       = "guitar-notes-${aws_apigatewayv2_api.api_gateway.id}"
  user_pool_id = aws_cognito_user_pool.notebook.id
}

resource "aws_cognito_identity_provider" "google" {
  count         = local.google_enabled ? 1 : 0
  user_pool_id  = aws_cognito_user_pool.notebook.id
  provider_name = "Google"
  provider_type = "Google"

  provider_details = {
    client_id        = var.google_oauth.client_id
    client_secret    = var.google_oauth.client_secret
    authorize_scopes = "openid email profile"
  }
  attribute_mapping = { email = "email" }
}

resource "aws_cognito_user_pool_client" "notebook" {
  name                    = "guitar-notes-web"
  user_pool_id            = aws_cognito_user_pool.notebook.id
  generate_secret         = false
  refresh_token_validity  = 30
  enable_token_revocation = true
  explicit_auth_flows     = ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]

  supported_identity_providers         = local.google_enabled ? ["COGNITO", aws_cognito_identity_provider.google[0].provider_name] : ["COGNITO"]
  allowed_oauth_flows_user_pool_client = local.google_enabled
  # Explicit empty lists clear the previous OAuth settings when Google is disabled.
  allowed_oauth_flows  = local.google_enabled ? ["code"] : []
  allowed_oauth_scopes = local.google_enabled ? ["openid", "email", "profile"] : []
  callback_urls        = local.google_enabled ? [for origin in var.frontend_origins : "${origin}/"] : []
}

