variable "google_oauth" {
  description = "Optional Google web OAuth client for Cognito federation."
  type = object({
    client_id     = string
    client_secret = string
  })
  sensitive = true
  default   = null
}

module "notebook" {
  source           = "../../modules/notebook"
  google_oauth     = var.google_oauth
  aws_region       = var.aws_region
  frontend_origins = setunion(var.frontend_origins, toset([local.frontend_url]))
}
