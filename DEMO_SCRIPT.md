# Voice Kirana — 3-Minute End-to-End Demo Script

Start the app with `npm run dev` and open `http://localhost:5173`.

## 1. Customer: Voice-to-List & Review (0:00 – 0:45)
1. Stay on the default **Customer** role. Optionally toggle **हिंदी** in the top bar to showcase bilingual UI.
2. Tap the **▶ Hinglish Weekly** sample chip (or tap the large teal **Mic** button and speak *"2 kilo aata, 1 litre tel, paanch sau gram cheeni aur 6 ande chahiye"*).
3. Point out the normalized editable list:
   - `aata` -> `wheat flour` (`2 kg`)
   - `tel` -> `cooking oil` (`1 litre`)
   - `paanch sau gram cheeni` -> `sugar` (`500 g`)
   - `6 ande` -> `eggs` (`6 piece`)
4. Edit any quantity inline, reorder an item, or switch to **Budget Rashan** (`"Rs 1500 mein mahine ka rashan"`) to show automated budget planning.

## 2. Customer: Nearby Stores & Multi-Store Quotes (0:45 – 1:25)
1. Tap **Find Nearby Kirana Stores**.
2. Keep **Gupta Kirana & General Store** (`0.26 km`) and **Bansal Super Kirana Mart** (`0.92 km`) selected and tap **Compare Live Store Quotes**.
3. Highlight real-time inventory intelligence:
   - **Gupta Kirana** shows `eggs` as **PARTIAL** (only `4` in stock out of `6` requested).
   - **Bansal Mart** shows `wheat flour` as **UNAVAILABLE** with clickable in-stock alternatives like **Patanjali Whole Wheat Chakki Atta (₹42)**!
4. Choose **Home Delivery** or **Store Pickup**, and tap **Send Order to Kirana** on **Gupta Kirana**.

## 3. Shopkeeper: Live Alert, Bill Confirmation & Status Updates (1:25 – 2:10)
1. Click **Shopkeeper** in the top role switcher.
2. On **Incoming Orders**, see the newly arrived order highlighted with an amber alert.
3. Adjust a quantity or rate, add a shopkeeper note (e.g. *"Fresh chakki atta packed"*), and tap **Confirm Final Bill & Accept**.
4. Switch briefly to **Inventory** (show search, stock toggle, and **Bulk Upload CSV/Excel**) and **Insights** (top-selling items & out-of-stock restock alerts).

## 4. Customer: UPI Payment, Tracking, PDF Invoice & 1-Tap Repeat (2:10 – 2:45)
1. Switch back to **Customer** -> **3. Orders**.
2. Notice the status moved to **Bill Confirmed**. Switch between Delivery/Pickup if desired, enter UPI VPA, and tap **Pay via UPI (Razorpay Sandbox)**.
3. Switch back to **Shopkeeper** and advance the order: **Mark Packed** -> **Out for Delivery** -> **Mark Completed**.
4. Back on **Customer**, tap **Download PDF Bill** to download the itemized tax invoice, and **Repeat Order (1-Tap)** to reload the basket instantly.

## 5. Admin Panel (2:45 – 3:00)
1. Switch to **Admin** in the top bar.
2. View platform GMV & order metrics, and click **Approve** on **Shanti Nagar Fresh Kirana (Pending)**.
