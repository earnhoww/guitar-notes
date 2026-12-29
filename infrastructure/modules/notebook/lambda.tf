locals {
  notebook_function_name = "guitar-notes-notebook"
  notebook_bucket        = aws_s3_bucket.guitar-notes-bucket
}

data "archive_file" "notebook" {
  type             = "zip"
  source_file      = "${path.module}/../../../backend/dist/notebook.mjs"
  output_path      = "${path.root}/.terraform/notebook.zip"
  output_file_mode = "0644"
}

resource "aws_iam_role" "notebook" {
  name = local.notebook_function_name
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_cloudwatch_log_group" "notebook" {
  retention_in_days = local.use_floci ? null : 14
  name              = "/aws/lambda/${local.notebook_function_name}"
}

resource "aws_iam_role_policy" "notebook" {
  name = "notebook-storage-and-logs"
  role = aws_iam_role.notebook.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "DetectMissingNotebooks"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = local.notebook_bucket.arn
      },
      {
        Sid      = "ReadAndWriteNotebooks"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject"]
        Resource = "${local.notebook_bucket.arn}/notebooks/*"
      },
      {
        Sid      = "WriteFunctionLogs"
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.notebook.arn}:*"
      },
    ]
  })
}

resource "aws_lambda_function" "notebook" {
  function_name = local.notebook_function_name
  role          = aws_iam_role.notebook.arn
  runtime       = "nodejs24.x"
  handler       = "notebook.handler"
  timeout       = 10

  filename         = data.archive_file.notebook.output_path
  source_code_hash = data.archive_file.notebook.output_base64sha256

  environment {
    variables = merge({
      NOTEBOOK_BUCKET   = local.notebook_bucket.bucket
      SESSION_CLIENT_ID = aws_cognito_user_pool_client.notebook.id
      SESSION_ORIGINS   = jsonencode(var.frontend_origins)
      SESSION_OAUTH_URL = !local.google_enabled ? "" : local.use_floci ? "http://floci:4566/cognito-idp/oauth2/token" : "https://${aws_cognito_user_pool_domain.notebook[0].domain}.auth.${var.aws_region}.amazoncognito.com/oauth2/token"
    }, local.use_floci ? { AWS_ENDPOINT_URL_S3 = "http://floci:4566", SESSION_FLOCI = "http://floci:4566" } : {})
  }

  depends_on = [aws_iam_role_policy.notebook]
}
