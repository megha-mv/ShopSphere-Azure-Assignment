# ShopSphere – Azure L1 Assignment Starter

A deadline-focused, runnable e-commerce demonstration with Azure deployment assets.

## Important scope statement
The local application is runnable without an Azure subscription or payment card. Local demonstrations and Azure deployment templates are different things: Terraform files, Azure Functions, Logic Apps definitions, and pipeline deployment stages do not mean those managed Azure resources have been deployed. Do not present local screenshots as screenshots of live Azure resources.

## Prerequisites
- Node.js 20 LTS (or a currently supported Node.js LTS)
- Git
- VS Code (recommended)
- Optional: Azure DevOps account, Azure Functions Core Tools, Terraform, Azure CLI
- Docker is optional; Dockerfiles are included but not required to run locally.

## 1. Run locally (no Docker, no .NET)
Open PowerShell in the `ShopSphere-Azure-Assignment` folder:

```powershell
cd backend
npm install
npm run dev
```

Open a second PowerShell window:

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL printed in the terminal (normally http://localhost:5173).
Backend health: http://localhost:4000/api/health
Metrics: http://localhost:4000/metrics

The backend stores data in `backend/data/db.json`. It creates this file on first run.

## 2. Demonstrate the application
1. Open the web app.
2. View the product catalogue.
3. Add products to the cart.
4. Place an order.
5. Open the Orders section and refresh until the order changes from `Processing` to `Completed`.
6. Check `backend/data/db.json` for persisted order data.
7. Open `/metrics` to show request and response-time metrics.

## 3. Optional Azure Blob Storage emulator
Install Azurite without Docker:

```powershell
npm install -g azurite
azurite --location .\azurite-data --silent
```

Azurite Blob endpoint is normally `http://127.0.0.1:10000/devstoreaccount1`.
Use Azure Storage Explorer to inspect the emulator if installed. The app currently runs with a local image URL fallback; configure a real Azure Storage connection only when you have an Azure storage account.

## 4. Azure Functions
The `azure-functions/OrderProcessor` folder contains a Node.js Azure Functions queue-trigger example. It requires Azure Functions Core Tools and a Storage emulator (Azurite) to run locally. It is a separate demonstration from the built-in local order worker.

```powershell
cd azure-functions/OrderProcessor
npm install
func start
```

For a local queue-trigger test, start Azurite first and create a queue named `orders`. A queue message should contain JSON with an `orderId` property.

## 5. Azure DevOps – Repository and CI Pipeline

The ShopSphere project is hosted in Azure DevOps Repos.

Repository: ShopSphere
Branch: main

The YAML pipeline is available at:
`pipelines/azure-pipelines.yml`

### CI Pipeline implementation

The pipeline performs the following steps:

1. Checkout source code.
2. Install Node.js.
3. Install backend dependencies and run tests.
4. Install frontend dependencies.
5. Build the React + TypeScript frontend using Vite.
6. Verify the generated `dist` directory.
7. Publish the frontend build as an Azure DevOps artifact named `shopsphere-frontend`.

### Pipeline execution evidence

- Pipeline run: #14
- Branch: main
- Result: Successful
- Published artifacts: 1
- Frontend production build: Successful
- Artifact downloaded and browser-tested successfully.

### Deployment limitation

The Azure App Service deployment stage is not included in the current pipeline because an Azure subscription and authorized Azure Resource Manager service connection were unavailable.

The frontend artifact is published successfully and is ready for a future deployment configuration.

## 6. Terraform
The `infrastructure/` directory contains an Azure resource template for a resource group, VNet, two subnets, App Service, Azure SQL, Storage, Log Analytics, Application Insights, Private Endpoint, and an alert rule.

Terraform deployment creates billable Azure resources and requires an Azure subscription, permissions, and Azure CLI login. Do not run `terraform apply` without an authorised subscription and a cost review.

To format/check syntax locally when Terraform is installed:
```powershell
cd infrastructure
terraform fmt -recursive
terraform init -backend=false
terraform validate
```
Provider initialization requires internet access. Validation may identify provider-version or configuration issues that must be resolved before deployment.

## 7. Evidence checklist
Capture your own screenshots:
- Local app catalogue and cart
- Order created and then completed
- Backend health endpoint and metrics endpoint
- SQL schema file and Terraform VNet/subnet configuration
- Azure Functions source and local execution logs (if run)
- Logic Apps workflow JSON
- Azure DevOps repository and successful YAML build
- Terraform plan/validation output (not a deployed-resource screenshot)

## Requirement mapping
1. Resource Group: `infrastructure/main.tf`
2. VNet + subnets: `infrastructure/main.tf`
3. Web App: `infrastructure/main.tf` (cloud target); local app is the demo
4. Azure SQL + firewall/private endpoint: `infrastructure/main.tf`, `database/schema.sql`
5. Blob Storage: Terraform storage account + optional Azurite emulator
6. Azure Functions: `azure-functions/OrderProcessor`
7. Logic Apps: `logic-apps/order-completed.workflow.json`
8. Monitor + Log Analytics: Terraform diagnostic settings + workspace; local request logs
9. CPU/response alerts: Terraform metric alert template; local `/metrics`
10. Application Insights: SDK dependency and instrumentation hook in backend
11. Azure DevOps/Repos: create project and import repository
12. YAML CI/CD: `pipelines/azure-pipelines.yml`

## Known limitations
- Local JSON storage is a lightweight demo store, not a relational SQL database.
- Local request metrics are not Azure Monitor metrics.
- Azurite is an emulator, not a cloud Storage Account.
- The included Azure Functions queue trigger and Logic Apps workflow need cloud/emulator configuration and credentials to execute end-to-end.
- Azure App Service deployment, Azure SQL Private Link, Azure Monitor alerts, and live Application Insights require Azure resources.
