mock_provider "aws" {
  mock_resource "aws_iam_role" {
    defaults = { arn = "arn:aws:iam::123456789012:role/example" }
  }
  mock_resource "aws_apigatewayv2_api" {
    defaults = { execution_arn = "arn:aws:execute-api:us-east-1:123456789012:example" }
  }
}
mock_provider "archive" {}

override_resource {
  target = aws_cloudfront_distribution.frontend
  values = {
    domain_name = "example.cloudfront.net"
    arn         = "arn:aws:cloudfront::123456789012:distribution/EXAMPLE"
  }
}

run "private_origin" {
  variables {
    frontend_origins = ["http://localhost:5173"]
  }
  assert {
    condition     = contains(output.frontend_origins, output.frontend_url) && contains(output.frontend_origins, "http://localhost:5173")
    error_message = "Add the distribution to the configured notebook origins."
  }
  assert {
    condition     = aws_cloudfront_distribution.frontend.ordered_cache_behavior[0].path_pattern == "/auth/session" && aws_cloudfront_distribution.frontend.ordered_cache_behavior[0].max_ttl == 0 && contains(aws_cloudfront_distribution.frontend.ordered_cache_behavior[0].allowed_methods, "POST")
    error_message = "Session requests must reach the API without caching."
  }
  assert {
    condition     = output.frontend_url == "https://example.cloudfront.net" && aws_cloudfront_distribution.frontend.default_cache_behavior[0].viewer_protocol_policy == "redirect-to-https"
    error_message = "Publish the CloudFront HTTPS URL and redirect HTTP requests."
  }
  assert {
    condition     = aws_s3_bucket_public_access_block.frontend.block_public_policy && aws_s3_bucket_public_access_block.frontend.restrict_public_buckets && aws_cloudfront_origin_access_control.frontend.signing_behavior == "always"
    error_message = "The frontend bucket must stay private with signed origin requests."
  }
  assert {
    condition     = jsondecode(aws_s3_bucket_policy.frontend.policy).Statement[0].Condition.StringEquals["AWS:SourceArn"] == aws_cloudfront_distribution.frontend.arn
    error_message = "Scope the S3 read grant to this distribution."
  }
}
