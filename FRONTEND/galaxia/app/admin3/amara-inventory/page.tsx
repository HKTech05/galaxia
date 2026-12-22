import InventoryManager from "../../components/InventoryManager";

export default function AmaraInventoryPage() {
    return (
        <InventoryManager
            propertyScope="amara"
            title="Amara Inventory"
            subtitle="Manage Amara Farms menu items, stock levels, and view order insights."
            menuPdfFilename="Galaxia_Amara_Farms_Menu.pdf"
            stockPdfFilename="Galaxia_Amara_Farms_Stock.pdf"
            reportTitle="GALAXIA RESORTS — AMARA FARMS INVENTORY SALES REPORT"
            reportFilenamePrefix="Amara_Inventory_Report"
            ownerOnly={true}
        />
    );
}
