variable "google_oauth" {
  description = "Optional Google web OAuth client for local Cognito federation."
  type = object({
    client_id     = string
    client_secret = string
  })
  sensitive = true
  default   = null

  validation {
    condition     = var.google_oauth == null ? true : alltrue([for value in values(var.google_oauth) : try(trimspace(value) != "", false)])
    error_message = "Provide both Google client credentials or omit google_oauth."
  }
}

locals {
  google_enabled = nonsensitive(var.google_oauth != null)
}

resource "aws_cognito_user_pool" "notebook" {
  name = "guitar-notes"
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
  name                = "guitar-notes-web"
  user_pool_id        = aws_cognito_user_pool.notebook.id
  generate_secret     = false
  explicit_auth_flows = ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]

  supported_identity_providers         = local.google_enabled ? ["COGNITO", aws_cognito_identity_provider.google[0].provider_name] : ["COGNITO"]
  allowed_oauth_flows_user_pool_client = local.google_enabled
  # Explicit empty lists clear the previous OAuth settings when Google is disabled.
  allowed_oauth_flows  = local.google_enabled ? ["code"] : []
  allowed_oauth_scopes = local.google_enabled ? ["openid", "email", "profile"] : []
  callback_urls        = local.google_enabled ? ["http://localhost:5173/", "http://localhost:8080/"] : []
}

output "google_enabled" {
  value = local.google_enabled
}

output "user_pool_id" {
  value = aws_cognito_user_pool.notebook.id
}

output "user_pool_client_id" {
  value = aws_cognito_user_pool_client.notebook.id
}
