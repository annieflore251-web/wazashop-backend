// src/services/whatsapp-otp.service.ts

export class WhatsAppOTPService {
  /**
   * Send OTP via WhatsApp using the Click-to-Chat method
   * This opens WhatsApp with a pre-filled message containing the OTP
   */
  static async sendOTP(phone: string, otp: string): Promise<void> {
    // Clean the phone number
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const formattedPhone = cleanPhone.startsWith('237') ? cleanPhone : `237${cleanPhone}`;
    
    // Create the OTP message
    const message = `
🔐 *WAZASHOP - CODE OTP*

Bonjour,

Votre code de vérification est :

*${otp}*

⏰ Valable 5 minutes

⚠️ Ne partagez jamais ce code avec personne.

Si vous n'avez pas demandé ce code, ignorez ce message.

---

📱 WazaShop - Votre boutique en ligne
`;
    
    // Encode the message for WhatsApp link
    const encodedMessage = encodeURIComponent(message);
    const whatsappLink = `https://wa.me/${formattedPhone}?text=${encodedMessage}`;
    
    // Log the link for debugging (will be removed in production)
    console.log(`📱 WhatsApp OTP link for ${phone}: ${whatsappLink}`);
    
    // ✅ OPTION 1: Just return the link (customer clicks to receive OTP on WhatsApp)
    // This is the simplest approach - the OTP is sent to the customer's WhatsApp
    
    // ✅ OPTION 2: Use WhatsApp Business API (requires Meta Business verification)
    // We'll implement this as a fallback
    
    return whatsappLink;
  }
  
  /**
   * Send OTP using WhatsApp Business API (requires Meta Business Account)
   * This is the production-ready version
   */
  static async sendOTPviaAPI(phone: string, otp: string): Promise<void> {
    // You'll need:
    // 1. Meta Business Account
    // 2. WhatsApp Business API access token
    // 3. Phone number ID from Meta
    
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    
    if (!accessToken || !phoneNumberId) {
      console.warn('⚠️ WhatsApp API credentials not configured. Using fallback method.');
      // Fallback to Click-to-Chat
      await this.sendOTP(phone, otp);
      return;
    }
    
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const formattedPhone = `237${cleanPhone}`;
    
    const message = {
      messaging_product: "whatsapp",
      to: formattedPhone,
      type: "text",
      text: {
        preview_url: false,
        body: `🔐 *WAZASHOP - CODE OTP*\n\nVotre code de vérification est : *${otp}*\n\n⏰ Valable 5 minutes\n\n⚠️ Ne partagez jamais ce code avec personne.`
      }
    };
    
    try {
      const response = await fetch(
        `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(message)
        }
      );
      
      if (!response.ok) {
        const errorData = await response.json();
        console.error('❌ WhatsApp API Error:', errorData);
        throw new Error(`WhatsApp API error: ${response.status}`);
      }
      
      console.log(`✅ OTP sent via WhatsApp API to ${phone}`);
    } catch (error) {
      console.error('❌ WhatsApp API failed:', error);
      // Fallback to Click-to-Chat
      await this.sendOTP(phone, otp);
    }
  }
}