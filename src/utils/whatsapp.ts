
// src/utils/whatsapp.ts

export function generateWhatsAppMessage(order: any, shop: any): string {
  const itemsList =
    order.items_json && order.items_json.length > 0
      ? order.items_json
          .map((item: any, index: number) => {
            const originalPrice = item.original_price || item.price || 0;
            const negotiatedPrice = item.price || 0;
            const savings = originalPrice - negotiatedPrice;

            let itemText = `${index + 1}. ${item.title || item.name || "Produit"}
Quantité: ${item.quantity || 1}
Prix: ${negotiatedPrice.toLocaleString()} FCFA`;

            if (savings > 0) {
              itemText += `
 Prix original: ${originalPrice.toLocaleString()} FCFA
 Économie: ${savings.toLocaleString()} FCFA`;
            }

            return itemText;
          })
          .join("\n\n")
      : "Aucun produit";

  const clientPhone = order.client_phone || "";
  const cleanPhone = clientPhone.replace(/[^0-9]/g, "");

  const zone = order.delivery_zone || "Non spécifiée";

  return `
NOUVELLE COMMANDE WAZASHOP

Bonjour 👋

 Produit(s) commandé(s):
${itemsList}

─────────────────────
💰 Résumé:

Sous-total: ${(order.subtotal || 0).toLocaleString()} FCFA
 Zone: ${zone}
 Livraison: ${(order.delivery_cost || 0).toLocaleString()} FCFA
 Total: ${(order.total_price || 0).toLocaleString()} FCFA

─────────────────────

 Adresse:
${order.delivery_address || "Non spécifiée"}

 Client:
Nom: ${order.client_name || "Non renseigné"}
Téléphone: ${order.client_phone || "Non renseigné"}

─────────────────────

 Référence: ${order.order_reference || "N/A"}

 // Répondre: wa.me/${cleanPhone}

─────────────────────

 Statut: EN ATTENTE
 ${shop?.name || "WazaShop"}

Merci ! 🙏
`.trim();
}


export function createWhatsAppLink(
  phone: string | null | undefined,
  message: string
): string {
  if (!phone) {
    console.warn("⚠️ No WhatsApp phone number provided");
    return "#";
  }

  // Remove spaces, +, -, parentheses, etc.
  const cleanPhone = phone.replace(/[^0-9]/g, "");

  if (!cleanPhone) {
    console.warn("⚠️ WhatsApp phone number is empty");
    return "#";
  }

  // Add Cameroon country code if it isn't already present.
  const formattedPhone = cleanPhone.startsWith("237")
    ? cleanPhone
    : `237${cleanPhone}`;

  // Encode the message so it can safely be placed in the URL.
  const encodedMessage = encodeURIComponent(message);

  return `https://wa.me/${formattedPhone}?text=${encodedMessage}`;
}

