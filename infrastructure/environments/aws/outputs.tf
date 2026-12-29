output "frontend_url" {
  value = local.frontend_url
}

output "frontend_bucket" {
  value = aws_s3_bucket.frontend.bucket
}

output "cloud_config" {
  value = module.notebook.cloud_config
}

output "user_pool_id" {
  value = module.notebook.user_pool_id
}

output "user_pool_client_id" {
  value = module.notebook.user_pool_client_id
}

output "notebook_bucket" {
  value = module.notebook.notebook_bucket
}

output "frontend_origins" {
  value = module.notebook.frontend_origins
}
