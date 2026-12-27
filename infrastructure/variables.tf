variable "location" {
  type    = string
  default = "centralindia"
}
variable "project" {
  type    = string
  default = "shopsphere"
}
variable "sql_admin_login" {
  type    = string
  default = "shopsphereadmin"
}
variable "sql_admin_password" {
  type        = string
  sensitive   = true
  description = "Supply securely at apply time. Do not commit passwords."
}
