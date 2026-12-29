locals {
  frontend_url = "https://${aws_cloudfront_distribution.frontend.domain_name}"
}

resource "aws_s3_bucket" "frontend" {
  bucket_prefix = "guitar-notes-web-"
}

resource "aws_s3_bucket_public_access_block" "frontend" {
  bucket                  = aws_s3_bucket.frontend.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_cloudfront_origin_access_control" "frontend" {
  name                              = aws_s3_bucket.frontend.bucket
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_distribution" "frontend" {
  enabled             = true
  default_root_object = "index.html"
  comment             = "Guitar Notes"

  origin {
    domain_name              = aws_s3_bucket.frontend.bucket_regional_domain_name
    origin_id                = "frontend"
    origin_access_control_id = aws_cloudfront_origin_access_control.frontend.id
  }

  default_cache_behavior {
    target_origin_id       = "frontend"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    # Respect no-cache on the HTML and runtime configuration.
    min_ttl     = 0
    default_ttl = 0
    max_ttl     = 31536000
    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }
}

resource "aws_s3_bucket_policy" "frontend" {
  bucket = aws_s3_bucket.frontend.id
  policy = templatefile("${path.module}/frontend-policy.json.tftpl", {
    bucket_arn       = aws_s3_bucket.frontend.arn
    distribution_arn = aws_cloudfront_distribution.frontend.arn
  })
  depends_on = [aws_s3_bucket_public_access_block.frontend]
}
