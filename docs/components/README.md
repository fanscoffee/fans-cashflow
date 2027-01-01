# Componentes propios

Inventario: **53 archivos TSX en `src/components` sin pruebas + Providers + orders-client = 55 módulos** fuera de páginas/layouts (31-12-2026). Los internos se documentan en secciones de su módulo; nombres repetidos (`Input`, `Card`, `Section`) son implementaciones distintas.

## Contratos de lectura comunes

- «Cliente» indica ejecución en frontera React cliente; un módulo sin directiva puede ser importado por uno cliente.
- Un callback `onCancel`/`onBack` cambia vista local, **no revierte** mutaciones completadas. `onSaved`/`onComplete` suele recargar al padre.
- Sin estado/efectos/peticiones significa componente presentacional; la mutación pertenece al padre/hook.
- Inputs nativos, etiquetas y estados disabled se describen por ficha. No se realizó auditoría WCAG ni navegación de teclado real; no dar por demostrado focus trap/restauración de foco en overlays.
- Los cuatro menús de acciones usan posicionamiento `fixed` dentro de su árbol React y listener `mousedown` exterior: no usan portal ni listener Escape. La cabecera y el combobox tienen sus propios controles de teclado; no trasladar esas garantías a todos los diálogos.

## Índice exhaustivo por módulo

| Ficha (mismo basename que fuente, salvo indicados) | Componentes |
|---|---|
| [providers](providers.md) (`src/app/providers.tsx`) | Providers |
| [orders-client](orders-client.md) (`src/app/encargos/orders-client.tsx`) | OrdersPage, FilterBar |
| [app-header](app-header.md) | AppHeader |
| [employee-area-page](employee-area-page.md) | EmployeeAreaPage |
| [employee-profile-panel](employee-profile-panel.md) | EmployeeProfilePanel |
| [employee-weekly-schedule](employee-weekly-schedule.md) | EmployeeWeeklySchedule |
| [sign-in-card](sign-in-card.md) | SignInCard |
| [passkey-manager](passkey-manager.md) | PasskeyManager |
| [notification-bell](notification-bell.md) | NotificationBell, OrderCard |
| [dashboard](dashboard.md) | Dashboard, Card |
| [sales-inventory-dashboard](sales-inventory-dashboard.md) | SalesInventoryDashboard, Card |
| [open-shift-form](open-shift-form.md) | OpenShiftForm |
| [shift-card](shift-card.md) | ShiftCard |
| [shift-close-modal](shift-close-modal.md) | ShiftCloseModal, InputField |
| [fund-correction-panel](fund-correction-panel.md) | FundCorrectionPanel |
| [inventory-page](inventory-page.md) | InventoryPage |
| [catalog-manager](catalog-manager.md) | CatalogManager |
| [product-form](product-form.md) | ProductForm, CatalogSelect, TextField, NumberField, CalculatedField, CheckboxField, Section |
| [product-actions](product-actions.md) | ProductActions |
| [product-combobox](product-combobox.md) | ProductCombobox |
| [suppliers-panel](suppliers-panel.md) | SuppliersPanel |
| [supplier-form](supplier-form.md) | SupplierForm, Section, TextField, NumberField, RatingField, TextareaField |
| [supplier-product-panel](supplier-product-panel.md) | SupplierProductPanel |
| [receipts-panel](receipts-panel.md) | ReceiptsPanel |
| [receipt-form](receipt-form.md) | ReceiptForm |
| [receipt-amounts-summary](receipt-amounts-summary.md) | ReceiptAmountsSummary |
| [physical-inventory-panel](physical-inventory-panel.md) | PhysicalInventoryPanel |
| [recipe-manager](recipe-manager.md) | RecipeManager |
| [recipe-editor](recipe-editor.md) | RecipeEditor |
| [shift-operations-panel](shift-operations-panel.md) | ShiftOperationsPanel |
| [invoices-panel](invoices-panel.md) | InvoicesPanel |
| [invoice-form](invoice-form.md) | InvoiceForm, Input |
| [invoice-actions](invoice-actions.md) | InvoiceActions |
| [invoice-validation](invoice-validation.md) | InvoiceValidation |
| [current-expense-form](current-expense-form.md) | CurrentExpenseForm |
| [current-expenses-tracking](current-expenses-tracking.md) | CurrentExpensesTracking |
| [payments-panel — retirado](payments-panel.md) | Ficha histórica; componente/formulario eliminados, páginas redirigen a Gastos |
| [accounting-panel](accounting-panel.md) | AccountingPanel |
| [accounting-invoice-form](accounting-invoice-form.md) | AccountingInvoiceForm, Input |
| [accounting-invoice-actions](accounting-invoice-actions.md) | AccountingInvoiceActions |
| [accounting-reconciliation-panel](accounting-reconciliation-panel.md) | AccountingReconciliationPanel |
| [accounting-capture-details](accounting-capture-details.md) | AccountingCaptureDetails |
| [accounting-capture-link-panel](accounting-capture-link-panel.md) | AccountingCaptureLinkPanel |
| [shift-tickets-panel](shift-tickets-panel.md) | ShiftTicketsPanel |
| [order-form](order-form.md) | OrderForm |
| [order-filters](order-filters.md) | OrderFilters |
| [order-list](order-list.md) | OrderList |
| [order-cards](order-cards.md) | OrderCards |
| [order-table](order-table.md) | OrderTable, SortableHeader |
| [order-actions](order-actions.md) | OrderActions, PaidIcon, DeliveredIcon |
| [order-location-badge](order-location-badge.md) | OrderLocationBadge |
| [order-coupon-badge](order-coupon-badge.md) | OrderCouponBadge |
| [coupon-verifier](coupon-verifier.md) | CouponVerifier |
| [pending-coupons](pending-coupons.md) | PendingCoupons |
| [coupon-share-button](coupon-share-button.md) | CouponShareButton |

Las fuentes se enlazan desde cada ficha. [Páginas](../pages/README.md) · [Flujos](../flows/README.md) · [Índice general](../README.md).
