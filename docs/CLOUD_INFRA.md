### Lambda + API Gateway


### S3 
- S3 to store JSON notebooks of users
    - Standard tier
- Serve `/dist` frontend on S3 static hosting. 

### DynamoDB 
- userID from Cognito


## Terraform Notes
`infrastructure\provider.tf`
- the endpoints not specified in this file will use the default AWS ones. 
- commands: `terraform init`, `terraform plan`, `terraform apply`
- `.terraform.lock.hcl` is like the version number/version control. 