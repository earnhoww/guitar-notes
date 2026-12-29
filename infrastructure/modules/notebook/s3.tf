resource "aws_s3_bucket" "guitar-notes-bucket" {
  bucket        = local.use_floci ? "guitar-notes-bucket" : null
  tags          = local.use_floci ? { Name = "Guitar Notes Bucket", Environment = "Dev" } : {}
  bucket_prefix = local.use_floci ? null : "guitar-notes-"
}

resource "aws_s3_bucket_public_access_block" "notebook" {
  count                   = local.use_floci ? 0 : 1
  bucket                  = local.notebook_bucket.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

