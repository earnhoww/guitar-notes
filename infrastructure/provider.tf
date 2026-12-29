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

locals {
  floci_endpoint = "http://127.0.0.1:4566"
}

provider "aws" {
  region     = "us-east-1"
  access_key = "test"
  secret_key = "test"

  # Keep S3 bucket tagging on the local S3 endpoint instead of S3 Control.
  skip_credentials_validation = true
  skip_requesting_account_id  = true
  skip_metadata_api_check     = true
  s3_use_path_style           = true

  endpoints {
    apigatewayv2   = local.floci_endpoint
    cognitoidp     = local.floci_endpoint
    dynamodb       = local.floci_endpoint
    secretsmanager = local.floci_endpoint
    s3             = local.floci_endpoint
    sns            = local.floci_endpoint
    sqs            = local.floci_endpoint
    ssm            = local.floci_endpoint
    sts            = local.floci_endpoint
    lambda         = local.floci_endpoint
    iam            = local.floci_endpoint
    logs           = local.floci_endpoint
  }
}
