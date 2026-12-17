-- AlterTable
ALTER TABLE "AccountingInvoice" ADD COLUMN "otherVatTaxes" JSONB NOT NULL DEFAULT '[]';
