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
  source         = "../../modules/notebook"
  google_oauth   = var.google_oauth
  floci_endpoint = local.floci_endpoint
}
