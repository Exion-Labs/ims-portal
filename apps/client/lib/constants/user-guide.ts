export interface UserGuideStep {
  title: string;
  description: string;
}

export interface UserGuideSection {
  id: string;
  title: string;
  category: string;
  summary: string;
  /** Route prefixes matched to automatically show this guide when `?` is clicked on a page. */
  routePrefixes: string[];
  feature?: string;
  permission?: string;
  steps: UserGuideStep[];
  tips?: string[];
}

export const USER_GUIDE_SECTIONS: UserGuideSection[] = [
  {
    id: "dashboard",
    title: "Dashboard & Navigation",
    category: "Getting Started",
    summary:
      "Monitor inventory value, open sales and purchase orders, low-stock alerts, and jump quickly to any screen.",
    routePrefixes: ["/"],
    steps: [
      {
        title: "Review KPIs & 30-Day Order Volume",
        description:
          "Use the top KPI cards to check Total Inventory Value, Open Sales Orders, Open Purchase Orders, and Low Stock Alerts. The inventory value covers the stock that you own. If it is marked Incomplete, the bar shows how many stock lots have a cost. Click the message to list the stock without a cost.",
      },
      {
        title: "Search",
        description:
          "Click Search at the top of the sidebar, or press Ctrl K (⌘ K on a Mac), to jump directly to any page or search records.",
      },
      {
        title: "View Only vs. Edit Mode",
        description:
          "Administrators can turn on Edit Mode with the switch in the top header to unlock structural edits such as renaming, moving, or deleting categories and warehouse locations. A yellow and black stripe appears under the header while Edit Mode is on.",
      },
    ],
    tips: [
      "Click the notification bell in the top-right header to review low-stock and order alerts.",
      "On any truncated table cell or dropdown, hover to preview the full value or click to copy it.",
    ],
  },
  {
    id: "parts",
    title: "Parts Catalog & Categories",
    category: "Inventory",
    summary:
      "Organize items into hierarchical categories, manage SKUs and low-stock thresholds, and import/export catalogs.",
    routePrefixes: ["/parts"],
    feature: "PARTS",
    steps: [
      {
        title: "Filter by Category",
        description:
          "Select a folder in the Categories panel on the left to filter items. Toggle 'Include subcategories' to view items inside nested folders.",
      },
      {
        title: "Create a New Item",
        description:
          "Click '+ New Item', enter a unique SKU / Item Code (1–3 letters, hyphen, and 3 digits such as A-001, EL-001, or SCN-001; automatically saved in uppercase and checked live for duplicates) and Item Name, optionally set Unit of Measure (defaults to pcs) and Low Stock Alert Threshold (defaults to 0), and choose whether you buy, sell, or serial-track the item.",
      },
      {
        title: "Manage Categories (Edit Mode)",
        description:
          "Turn on Edit Mode in the top header to see the '+ New' category button and the edit menu next to each category for renaming, moving, or deleting.",
      },
      {
        title: "Import or Export CSV / XLSX",
        description:
          "Open the menu (⋯) in the toolbar to bulk-import items from CSV/XLSX or export your current catalog.",
      },
    ],
    tips: [
      "Click any SKU / Item Code or Item Name to open the item detail page for pricing, suppliers, and stock history. Users who may see costs also see the average cost in stock and the last purchase cost beside the Cost Price. The Cost Price changes only when you edit it. The gross margin uses the average cost, or the Cost Price when no stock has a cost.",
    ],
  },
  {
    id: "stock",
    title: "Warehouse Locations & Stock",
    category: "Inventory",
    summary:
      "Track physical quantities across warehouses, aisles, and bins; transfer, count, split, or serialize stock.",
    routePrefixes: ["/stock"],
    feature: "STOCK",
    steps: [
      {
        title: "Browse by Warehouse Location",
        description:
          "Use the Locations tree on the left to filter stock by warehouse, room, aisle, or bin. Enable Edit Mode to add, edit, move, or delete locations.",
      },
      {
        title: "Add or Adjust Stock",
        description:
          "Click '+ New Stock Item' to record initial stock, or use 'Count / +/-' on an existing row to record a physical stock count or adjustment. Units that you add keep the cost of the lot. With the STOCK:COST permission you can enter a different cost for them, which gives the lot a weighted average cost.",
      },
      {
        title: "Transfer, Split, or Change Status",
        description:
          "Use 'Transfer' on a row to move full or partial stock to another bin, or open the '⋯' menu on a row to Change Status, Split Lot, or Serialize trackable items.",
      },
      {
        title: "Enter or Correct a Unit Cost",
        description:
          "With the STOCK:COST permission, click 'Enter Missing Costs' in the notice above the list to enter the cost of many stock items at once. The screen has one row for each part and suggests its Cost Price. Sold stock without a cost is included, because the profit on those sales depends on it. To enter the cost of a single lot, open the '⋯' menu on its row and select 'Enter Cost'. Use 'Correct Cost' when a cost was entered incorrectly and 'Write Down' when the stock has lost value. Each change requires a reason and is recorded in the audit log.",
      },
      {
        title: "Merge Lots",
        description:
          "Select two or more lots of the same item and status, then click 'Merge'. The new unit cost is the average weighted by quantity, so the total stock value does not change. Lots that are allocated or have an unknown cost cannot be merged.",
      },
      {
        title: "Inspect Audit History",
        description:
          "Click 'History' on any stock row to see every movement, count, and transfer recorded for that lot or serial.",
      },
    ],
    tips: [
      "Use 'Scan Barcode' from the toolbar menu to quickly look up stock items by barcode or serial number.",
    ],
  },
  {
    id: "transfers",
    title: "Stock Transfers",
    category: "Inventory",
    summary:
      "Create and dispatch formal transfer orders to move inventory between warehouse locations.",
    routePrefixes: ["/transfers"],
    feature: "TRANSFERS",
    steps: [
      {
        title: "Create a Transfer Order",
        description:
          "Click '+ New Transfer Order', choose the Source Location, Destination Location, Stock Item, and Quantity, then submit.",
      },
      {
        title: "Dispatch & Complete",
        description:
          "Track transfer statuses from Pending through Complete to maintain a clear record of inter-bin or inter-warehouse stock movements.",
      },
    ],
  },
  {
    id: "purchasing",
    title: "Purchase Orders & Receiving",
    category: "Purchasing",
    summary:
      "Create supplier purchase orders, apply line or order discounts, receive stock into bins, and record payments.",
    routePrefixes: ["/purchasing"],
    feature: "PURCHASING",
    steps: [
      {
        title: "Create a Purchase Order",
        description:
          "Click '+ New Purchase Order', select the Supplier, choose 'Pay now' or 'On credit', and enter the optional Default Receiving Bin, Target Delivery Date, and any Order Discount, then submit.",
      },
      {
        title: "Buy from a Walk-in Seller",
        description:
          "Select 'New / Walk-in' and enter the name of the seller. Add items from the catalog and enter a unit price for each item. Record the full payment before you receive the items. This option is available when your plan includes walk-in orders.",
      },
      {
        title: "Add Line Items & Issue Order",
        description:
          "Open the PO detail page, add supplier SKUs with pack quantity and unit price (in LKR), then change the order status to Placed / Issued.",
      },
      {
        title: "Receive Stock into Warehouse",
        description:
          "Click 'Receive' on any open PO line, confirm the quantity of packs, destination bin, and the date on which the goods arrived, and optionally enter a batch code. Stock is added automatically, and credit days count from the latest receiving date.",
      },
      {
        title: "Record Supplier Payments",
        description:
          "Use the Payments section on the PO detail page to record partial or full payments and track remaining balance due.",
      },
    ],
    tips: [
      "Note: Supplier Returns (RTV) under Purchasing lets you return defective or excess received stock back to a supplier.",
      "To correct an order that was created by mistake, open the full user guide and select 'Reverse a Purchase Order'.",
    ],
  },
  {
    id: "purchasing-returns",
    title: "Supplier Returns (RTV)",
    category: "Purchasing",
    summary:
      "Return defective or excess stock back to suppliers and track debit notes and settlements.",
    routePrefixes: ["/purchasing/returns"],
    feature: "PURCHASING",
    steps: [
      {
        title: "Create an RTV",
        description:
          "Click '+ New Supplier Return (RTV)' to create the return header (Supplier, Resolution Type, and Currency), then open its detail page and select '+ Add Stock Line' to enter items and quantities.",
      },
      {
        title: "Ship & Settle",
        description:
          "Confirm return dispatch to deduct stock, then record the supplier debit note or refund settlement.",
      },
    ],
  },
  {
    id: "reverse-purchase-order",
    title: "Reverse a Purchase Order",
    category: "Purchasing",
    summary:
      "Correct a purchase order that was created by mistake. The steps depend on whether you have paid for it or received the goods.",
    // Shares its route with "purchasing", which is listed first and stays the guide for the page.
    routePrefixes: ["/purchasing"],
    feature: "PURCHASING",
    steps: [
      {
        title: "Check What Has Happened",
        description:
          "Open the order and check the received quantities and the payments. If nothing was received, follow step 2 only. If goods were received, start at step 3.",
      },
      {
        title: "Nothing Received: Void Payments and Cancel",
        description:
          "If a payment is recorded, click 'Void' beside it. Then click 'Cancel' at the top of the order. The quantity on order is released. Nothing else is needed.",
      },
      {
        title: "Partly Received: Close the Remaining Quantity",
        description:
          "Click 'Close Remaining' so that the supplier is no longer expected to deliver the rest. This does not reverse the goods that you already received. If everything was received, go to step 4.",
      },
      {
        title: "Create the Supplier Return",
        description:
          "Click 'Create Return (RTV)' on the order, then 'Add Stock Line' for each received item. Enter 0 in 'Repl. Qty'. If you leave it blank, the return expects replacement goods and no refund is due.",
      },
      {
        title: "Ship the Goods Back",
        description:
          "Click 'Ship to Supplier' and confirm. The goods leave your stock and the supplier owes you their value.",
      },
      {
        title: "Settle the Money",
        description:
          "If the order is unpaid, click 'Offset Unpaid PO Balance' on the return. If you paid, click 'Record Supplier Settlement' and record the refund or the supplier credit note. If the order is partly paid, offset the unpaid balance first and then record the rest.",
      },
      {
        title: "Check the Result",
        description:
          "The return should have no remaining balance and the order should have no balance due, apart from any extra charges. Check the quantity of each item in Stock.",
      },
    ],
    tips: [
      "Void a payment only if it was recorded by mistake or the money has come back to you. If the supplier will refund a real payment, keep the payment and record the refund on the return.",
      "Extra charges such as freight are not reversed by a return. They remain payable to the supplier.",
      "You can return only the goods that you still have. If you sold some of them by mistake, reverse the sales order first.",
      "The original entries remain in the records, and the reversal is added with its own date. Orders are not deleted.",
    ],
  },
  {
    id: "sales",
    title: "Sales Orders & Shipments",
    category: "Sales",
    summary:
      "Create customer sales orders, allocate warehouse stock, ship orders, generate invoices, and record payments.",
    routePrefixes: ["/sales"],
    feature: "SALES",
    steps: [
      {
        title: "Create a Sales Order",
        description:
          "Click '+ New Sales Order', choose the Customer, and select 'Pay now' or 'On credit' with 15, 30, or 60 days or a chosen date. Credit days count from the latest delivery. 'Pay now' leaves the order unpaid until you record the payment.",
      },
      {
        title: "Sell to a Walk-in Customer",
        description:
          "Select 'New / Walk-in' and enter the name and, optionally, the phone number of the guest. Record the full payment before you complete a shipment or mark services as delivered. You can also save the guest as a customer, and the order then follows the usual payment terms. This option is available when your plan includes walk-in orders.",
      },
      {
        title: "Add Lines & Allocate Stock",
        description:
          "On the Sales Order detail page, add salable items and allocate available warehouse stock to each line.",
      },
      {
        title: "Issue the Order Within the Credit Limit",
        description:
          "Click 'Issue Order'. If the unpaid balance would take the customer above the credit limit, record a payment or have a user with the ORDER:CREDIT_APPROVE permission approve the order with a reason. The limit is checked again when the order total increases, when a shipment is completed, and when services are delivered.",
      },
      {
        title: "Ship & Print Invoice",
        description:
          "Create and complete a shipment to deduct allocated stock, then open the Sales Invoice dialog to print or save an A4 invoice.",
      },
      {
        title: "Record Customer Payments",
        description:
          "Record payments directly on the Sales Order or collect lump-sum payments across multiple orders from Receivables (AR).",
      },
    ],
    tips: [
      "To correct an order that was created by mistake, open the full user guide and select 'Reverse a Sales Order'.",
    ],
  },
  {
    id: "sales-receivables",
    title: "Receivables (AR) & Aging",
    category: "Sales",
    summary:
      "Monitor customer open balances, overdue aging buckets, credit limits, and collect lump-sum payments.",
    routePrefixes: ["/sales/receivables"],
    feature: "SALES",
    steps: [
      {
        title: "Review Aging & Credit Alerts",
        description:
          "Use the top summary tiles and 'Overdue Only' / 'Credit Hold / Over Limit' filters to identify customers requiring follow-up.",
      },
      {
        title: "Receive Customer Payment",
        description:
          "Click 'Receive Customer Payment' to record a lump-sum receipt and allocate it across one or more open Sales Orders.",
      },
    ],
  },
  {
    id: "sales-returns",
    title: "Customer Returns (RMA)",
    category: "Sales",
    summary:
      "Authorize customer returns, inspect returned items for restocking, quarantine, damage, or rejection, and issue credit notes.",
    routePrefixes: ["/sales/returns"],
    feature: "RETURNS",
    steps: [
      {
        title: "Create an RMA",
        description:
          "Click '+ New Return (RMA)' to create the return header (Customer, optional Original Sales Order, Resolution Type, and Currency), then select '+ Add Return Line' on the detail page to choose items and quantities (or use 'Walk-In / Counter' when there is no original Sales Order). For a walk-in guest, select the original Sales Order by its number or the name of the guest.",
      },
      {
        title: "Receive & Issue Credit Note",
        description:
          "Click 'Receive', select a Receiving Location, and choose an outcome (RESTOCK, QUARANTINED, DAMAGED, or REJECTED). For a counter return with no order, enter the Unit Cost if you know it; otherwise leave it blank. Then record settlements or print the Return Credit Note if needed.",
      },
    ],
  },
  {
    id: "reverse-sales-order",
    title: "Reverse a Sales Order",
    category: "Sales",
    summary:
      "Correct a sales order that was created by mistake. The steps depend on whether it was paid, shipped, or delivered.",
    // Shares its route with "sales", which is listed first and stays the guide for the page.
    routePrefixes: ["/sales"],
    feature: "SALES",
    steps: [
      {
        title: "Check What Has Happened",
        description:
          "Open the order and check the shipped quantities, the delivered services, and the payments. If nothing was shipped or delivered, go to step 3. If only goods were shipped, go to step 4.",
      },
      {
        title: "Services Delivered: Undo the Delivery",
        description:
          "An administrator clicks 'Undo Service Delivery' and enters a reason. If no goods were shipped, continue with step 3. Otherwise, go to step 4.",
      },
      {
        title: "Nothing Shipped or Delivered: Void Payments and Cancel",
        description:
          "If a payment is recorded, click 'Void' beside it. Then click 'Cancel' at the top of the order. The allocated stock becomes available again. Nothing else is needed.",
      },
      {
        title: "Goods Shipped: Close the Remaining Quantity",
        description:
          "If part of the order is still open, click 'Close Remaining'. This releases the stock that was not shipped. It does not reverse the goods that were shipped.",
      },
      {
        title: "Create the Customer Return",
        description:
          "Open Sales → Customer Returns (RMA) and click '+ New Return (RMA)'. Select the customer, the original sales order, and 'Money Refund'. Then use 'Add Return Line' for each shipped item.",
      },
      {
        title: "Receive the Goods",
        description:
          "Click 'Receive' on each line and select RESTOCK if the goods can be sold again. QUARANTINED is selected at first and keeps the goods out of available stock. REJECTED gives the customer no credit, so the sale is not reversed.",
      },
      {
        title: "Settle the Money",
        description:
          "If the order is unpaid, click 'Offset Unpaid Invoice' on the return. If the customer paid, click 'Record Refund / Store Credit'. If the order is partly paid, offset the unpaid balance first and then refund the rest.",
      },
      {
        title: "Check the Result",
        description:
          "The return should have no remaining balance and the order should have no balance due. Check the quantity of each item in Stock.",
      },
    ],
    tips: [
      "Void a payment only if it was recorded by mistake or the money was already given back. If you will refund a real payment, keep the payment and record the refund on the return.",
      "A restocking fee stays with you as income. Do not charge one when the order was your mistake.",
      "Store credit is not available to walk-in guests. Refund them in cash, by card, or by bank transfer.",
      "The original sale remains in the records, and the return is added with its own date. Orders are not deleted.",
    ],
  },
  {
    id: "manufacturing",
    title: "Manufacturing & Build Orders",
    category: "Manufacturing",
    summary:
      "Manage Bills of Materials (BOM), allocate component stock, and complete assembly build orders.",
    routePrefixes: ["/manufacturing"],
    feature: "MANUFACTURING",
    steps: [
      {
        title: "Create a Build Order",
        description:
          "Click '+ New Build Order', select the assembly part, quantity, source/destination locations, and target date.",
      },
      {
        title: "Allocate Components & Complete",
        description:
          "Allocate required BOM components from warehouse stock and complete the build output to add finished assemblies into inventory.",
      },
    ],
  },
  {
    id: "companies",
    title: "Companies & Partners",
    category: "Partners",
    summary:
      "Manage suppliers, manufacturers, and customers along with contacts, addresses, supplier SKUs, and credit limits.",
    routePrefixes: ["/companies"],
    feature: "COMPANIES",
    steps: [
      {
        title: "Create a Partner",
        description:
          "Click '+ New Company', enter the company name, contact details, payment terms, credit limit (LKR), and check one or more roles (Supplier, Manufacturer, Customer).",
      },
      {
        title: "Manage Supplier SKUs & Price Breaks",
        description:
          "Open a supplier's detail page to link internal parts to Vendor SKUs, pack sizes, MOQs, and tiered unit prices.",
      },
    ],
  },
  {
    id: "appointments",
    title: "Appointments & Scheduling",
    category: "Sales",
    summary:
      "Schedule customer appointments, track arrivals and completions from the dashboard card board or Sales tab.",
    routePrefixes: ["/sales/appointments"],
    feature: "APPOINTMENTS",
    steps: [
      {
        title: "Track Today & Upcoming Bookings",
        description:
          "Use the Dashboard Appointments widget to view color-coded cards (Next 5h, Today, Upcoming, Attended, Done) or switch between Today, Weekly, and Calendar views.",
      },
      {
        title: "Quick Attendance & Completion",
        description:
          "Click the circular Attended or Completed buttons directly on any appointment card or row to update status in one click.",
      },
      {
        title: "Create & Manage Appointments",
        description:
          "Open Sales → Appointments to search, filter by date or status, create new APT bookings, edit details, or cancel appointments.",
      },
      {
        title: "Book One or More Services",
        description:
          "Add each service to the appointment. The duration and estimated total are filled in from the catalog, and you can adjust the duration. Only active services that are for sale appear in the list.",
      },
      {
        title: "Check Out a Visit",
        description:
          "Select Checkout to bill the booked services, add products, apply a discount, and record payment in one step. Registered clients may leave a balance on their account. Walk-in guests pay in full. To correct a bill that contains only services, undo the service delivery and void the payments on the sales order, cancel it, and then reopen the appointment. An order with sold products cannot be cancelled, so record a return for the products.",
      },
    ],
  },
  {
    id: "finance",
    title: "Finance, Expenses & Reports",
    category: "Finance",
    summary: "Record expenses and bank entries, and read the profit and loss, the balance sheet, and the other financial reports.",
    routePrefixes: ["/finance", "/purchasing/payables"],
    feature: "ACCOUNTING",
    permission: "FINANCE:VIEW",
    steps: [
      {
        title: "Read a Report",
        description:
          "Open Reports, select a report, and choose the period. In the profit and loss you can compare with an earlier period. Click the name of an expense, or of an account in the balance sheet, to see the entries behind the amount. Print the report, save it as a PDF from the print window, or download it for Excel.",
      },
      {
        title: "Record an Expense",
        description:
          "In Expenses, click Record Expense and select a category, the amount, and the account that paid it. Choose Pay later if it is not paid yet, and click Pay when you pay it. Goods for sale are entered as purchase orders, not as expenses.",
      },
      {
        title: "Record Cash & Bank Entries",
        description:
          "In Cash & Bank, click Record Entry for a transfer between accounts, a cleared customer check, owner money, a loan, or other income. Payments from orders and expenses are added to the accounts automatically.",
      },
      {
        title: "Correct a Mistake",
        description:
          "Click Void on the entry and give a reason, then enter it again. A voided entry stays in the list and in the audit log.",
      },
      {
        title: "Pay Suppliers on Time",
        description: "Payables lists what you owe by supplier, with the due date of each order. Click an order to record the payment.",
      },
    ],
    tips: [
      "Owner money, loans, and transfers are not income or expenses, so they do not change the profit. Only the interest on a loan does.",
      "The profit and loss shows a warning when goods were sold without a known cost. Enter the cost of the stock to correct it.",
    ],
  },
  {
    id: "finance-settings",
    title: "Finance Setup",
    category: "Settings",
    summary: "Enter the opening balances, start the books, and close the periods that you have checked.",
    routePrefixes: ["/settings/finance"],
    feature: "ACCOUNTING",
    permission: "FINANCE:VIEW",
    steps: [
      {
        title: "Enter the Opening Balances",
        description:
          "Select Add Account for the cash drawer and for each bank account. Then enter the balance of each account, the loans you still owe, and the value of equipment. Leave a field blank until you know the amount, and enter 0 when there is none. Stock, customer balances, and supplier balances come from your records.",
      },
      {
        title: "Review and Start the Books",
        description:
          "Click Save and Review, finish anything listed there, and compare each amount with your own records. Then start the books. This cannot be undone.",
      },
      {
        title: "Close a Checked Period",
        description:
          "After you check the figures of a month, change the closed date to the last day of that month. Entries can no longer be dated in it. Opening a closed period again needs a reason.",
      },
    ],
  },
  {
    id: "settings",
    title: "Settings, Users, Roles & Audit Log",
    category: "Settings",
    summary:
      "Configure organization details, invite team members, assign RBAC roles, customize order numbering, and inspect the audit trail.",
    routePrefixes: ["/settings", "/help"],
    steps: [
      {
        title: "Access Settings from Profile Menu",
        description:
          "Click your user avatar in the top-right header and choose 'Tenant Settings' or 'Personal information' to open Settings.",
      },
      {
        title: "Bill Details",
        description:
          "Under Organization, enter the address, phone number, and terms and conditions that appear on customer bills. Set Bill Style to 'Cash/Credit Memo' for a compact bill with the salesman, the total in words, and signature lines.",
      },
      {
        title: "Users & Roles",
        description:
          "Invite team members under Users & Invitations and control granular module permissions under Roles & Permissions.",
      },
      {
        title: "Reference Formats & Audit Log",
        description:
          "Customize PO/SO/RMA numbering prefixes under Reference Formats, and review every field-level change in the immutable Audit Log.",
      },
      {
        title: "Data Review",
        description:
          "With the FINANCE:VIEW permission, open Data Review to list records saved under earlier rules, such as orders cancelled after shipping, prices saved as zero, and merged stock lots. Click 'Review' on a row, choose a decision, and enter a reason. Nothing changes until you decide.",
      },
      {
        title: "Theme & Dark Mode",
        description:
          "Choose a color theme under Appearance. Use the sun or moon button in the top header, or your profile menu on a phone, to switch between light and dark mode.",
      },
    ],
  },
];

/**
 * Finds the most specific UserGuideSection for a given pathname.
 */
export function findGuideForPath(
  pathname: string,
  sections: UserGuideSection[] = USER_GUIDE_SECTIONS
): UserGuideSection {
  let best: UserGuideSection | undefined;
  let bestLen = -1;

  for (const section of sections) {
    for (const prefix of section.routePrefixes) {
      const matches =
        prefix === "/"
          ? pathname === "/"
          : pathname === prefix || pathname.startsWith(`${prefix}/`);
      if (matches && prefix.length > bestLen) {
        best = section;
        bestLen = prefix.length;
      }
    }
  }

  return best ?? sections[0];
}
