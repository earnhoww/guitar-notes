terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.7"
    }
  }
}

variable "aws_region" {
  default = "us-east-1"
}

variable "frontend_origins" {
  type    = set(string)
  default = ["http://localhost:5173", "http://localhost:8080"]
  validation {
    condition = length(var.frontend_origins) > 0 && alltrue([
      for origin in var.frontend_origins : can(regex("^(https://[a-zA-Z0-9.-]+|http://localhost)(:[0-9]+)?$", origin))
    ])
    error_message = "Use HTTPS origins or HTTP localhost without a trailing slash."
  }
}

variable "google_oauth" {
  description = "Optional Google web OAuth client for Cognito federation."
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

variable "floci_endpoint" {
  type    = string
  default = null
}

locals {
  use_floci = var.floci_endpoint != null
}
