resource "aws_s3_bucket" "guitar-notes-bucket" {
  bucket = "guitar-notes-bucket"

  tags = {
    Name        = "Guitar Notes Bucket"
    Environment = "Dev"
  }
}