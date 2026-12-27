-- Azure SQL Database schema for ShopSphere.
-- Execute against an Azure SQL Database or compatible SQL Server instance.
CREATE TABLE dbo.Products (
    ProductId NVARCHAR(50) NOT NULL PRIMARY KEY,
    Name NVARCHAR(150) NOT NULL,
    Description NVARCHAR(1000) NULL,
    UnitPrice DECIMAL(12,2) NOT NULL CHECK (UnitPrice >= 0),
    ImageUrl NVARCHAR(2048) NULL,
    StockQuantity INT NOT NULL DEFAULT 0 CHECK (StockQuantity >= 0),
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
GO
CREATE TABLE dbo.Orders (
    OrderId UNIQUEIDENTIFIER NOT NULL PRIMARY KEY DEFAULT NEWID(),
    Status NVARCHAR(30) NOT NULL DEFAULT 'Processing',
    TotalAmount DECIMAL(12,2) NOT NULL CHECK (TotalAmount >= 0),
    CreatedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    CompletedAt DATETIME2 NULL
);
GO
CREATE TABLE dbo.OrderItems (
    OrderItemId BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    OrderId UNIQUEIDENTIFIER NOT NULL,
    ProductId NVARCHAR(50) NOT NULL,
    Quantity INT NOT NULL CHECK (Quantity > 0),
    UnitPrice DECIMAL(12,2) NOT NULL CHECK (UnitPrice >= 0),
    CONSTRAINT FK_OrderItems_Orders FOREIGN KEY (OrderId) REFERENCES dbo.Orders(OrderId),
    CONSTRAINT FK_OrderItems_Products FOREIGN KEY (ProductId) REFERENCES dbo.Products(ProductId)
);
GO
CREATE INDEX IX_Orders_CreatedAt ON dbo.Orders(CreatedAt DESC);
CREATE INDEX IX_Orders_Status ON dbo.Orders(Status);
GO
INSERT INTO dbo.Products(ProductId, Name, Description, UnitPrice, ImageUrl, StockQuantity)
VALUES
('p-100','Wireless Headphones','Comfortable over-ear headphones',2499,'https://placehold.co/480x320?text=Headphones',20),
('p-101','Smart Watch','Everyday fitness and notification watch',3999,'https://placehold.co/480x320?text=Smart+Watch',15),
('p-102','Laptop Backpack','Water-resistant everyday backpack',1299,'https://placehold.co/480x320?text=Backpack',30);
GO
