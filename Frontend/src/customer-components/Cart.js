import { useContext, useEffect, useState } from "react";
import { UserContext } from "../UserContext";
import Swal from "sweetalert2";

export default function Cart() {
  const [items, setItems] = useState([]);
  const { user } = useContext(UserContext);
  const userId = user?.id;
  const api = process.env.REACT_APP_BACKEND_API;

  const fetchCart = async () => {
    if (!userId) return;
    try {
      const response = await fetch(`${api}/cart/${userId}`);
      if (!response.ok) return;
      const responseObject = await response.json();
      setItems(responseObject.data || []);
    } catch (error) {
      setItems([]);
    }
  };
  useEffect(() => {
    fetchCart();
    const handleCartUpdate = () => fetchCart();
    window.addEventListener("cartUpdated", handleCartUpdate);
    return () => window.removeEventListener("cartUpdated", handleCartUpdate);
  }, [userId]);

  const updateQuantity = async (cartId, newQty) => {
    if (newQty < 1) return;
    try {
      await fetch(`${api}/cart/update/${cartId}?quantity=${newQty}`, { method: 'PUT' });
      fetchCart();
      window.dispatchEvent(new Event("cartUpdated"));
    } catch (error) {
    }
  };
  const removeItem = async (id) => {
    try {
      await fetch(`${api}/cart/delete/${id}`, { method: 'DELETE' });
      fetchCart();
      window.dispatchEvent(new Event("cartUpdated"));
    } catch (error) {
    }
  };
  const totalAmount = (items || []).reduce((sum, item) => {
    if (item.product && typeof item.product.price === 'number') {
      return sum + item.product.price * item.quantity;
    }
    return sum;
  }, 0);

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleCheckout = async () => {
    if (!user || !user.id) {
      Swal.fire({
        toast: true,
        icon: 'warning',
        title: 'Please login to checkout',
        position: 'top-end',
        showConfirmButton: false,
        timer: 1600,
      });
      return;
    }

    const res = await loadRazorpayScript();
    if (!res) {
      Swal.fire("Error", "Razorpay SDK failed to load. Are you online?", "error");
      return;
    }

    try {
      // 1. Create Order
      const response = await fetch(`${api}/razorpay/create-cart-order/${user.id}`, { method: 'POST' });
      if (!response.ok) {
        Swal.fire('Error', 'Failed to create order. Is your cart empty?', 'error');
        return;
      }
      const orderData = await response.json();

      // 2. Open Razorpay Checkout Modal
      const options = {
        key: 'rzp_test_RTHUaWxS96gPE2', // Enter the Key ID generated from the Dashboard
        amount: orderData.amount, // Amount is in currency subunits. Default currency is INR. Hence, 50000 refers to 50000 paise
        currency: orderData.currency,
        name: 'GrocyMart',
        description: 'Test Transaction',
        order_id: orderData.orderId,
        handler: async function (response) {
          // 3. Verify Payment and Place Order (in DB)
          const verifyResponse = await fetch(`${api}/razorpay/verify-cart-payment/${user.id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature
            })
          });

          if (verifyResponse.ok) {
            Swal.fire({ toast: true, icon: 'success', title: 'Order placed successfully!', position: 'top-end', showConfirmButton: false, timer: 1500 });
            // Close the offcanvas manually since we opened Razorpay
            const offcanvasEl = document.getElementById('cartOffcanvas');
            if (window.bootstrap) {
               const offcanvas = window.bootstrap.Offcanvas.getInstance(offcanvasEl) || new window.bootstrap.Offcanvas(offcanvasEl);
               offcanvas.hide();
            }
            fetchCart();
            window.dispatchEvent(new Event("cartUpdated"));
          } else {
            Swal.fire('Error', 'Payment verification failed', 'error');
          }
        },
        prefill: {
          name: user.name || '',
          email: user.email || '',
        },
        theme: {
          color: '#198754'
        }
      };

      const rzp1 = new window.Razorpay(options);
      rzp1.on('payment.failed', function (response){
        Swal.fire('Error', 'Payment Failed', 'error');
      });
      rzp1.open();

    } catch (error) {
      console.error(error);
      Swal.fire({
        toast: true, icon: 'error', title: 'Server error during checkout!',
        position: 'top-end', showConfirmButton: false, timer: 1500
      });
    }
  };

  if (!items) return <div className="text-center mt-5">Loading cart items...</div>

  return (
    <div className="offcanvas offcanvas-end" tabIndex="-1" id="cartOffcanvas" aria-labelledby="cartOffcanvasLabel">
      <div className="offcanvas-header border-bottom">
        <h5 className="offcanvas-title fw-bold fs-5">Your Cart</h5>
        <button type="button" className="btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
      </div>
      <div className="offcanvas-body p-0 d-flex flex-column justify-content-between">
        <div className="list-group list-group-flush overflow-auto px-2" style={{ maxHeight: 'calc(100vh - 160px)' }}>
          {items.map(item => (
            <div key={item.id} className="list-group-item py-3 border-bottom">
              <div className="d-flex align-items-start gap-3">
                <img src={item.product.imageUrl} alt={item.product.title} width="84" height="84" className="border rounded" style={{ objectFit: "contain" }} />
                <div className="flex-grow-1">
                  <div className="d-flex justify-content-between align-items-start">
                    <div>
                      <h6 className="mb-1">{item.product.title}</h6>
                      <small className="text-muted">{item.product.price}/{item.product.unit}</small>
                    </div>
                    <button onClick={() => removeItem(item.id)} className="btn btn-link p-0 text-danger fw-semibold" >
                      <i className="bi bi-trash3 me-1"></i>Remove
                    </button>
                  </div>
                  <div className="d-flex justify-content-between align-items-center mt-2">
                    <div className="btn-group" role="group">
                      <button className="btn btn-sm btn-outline-dark" onClick={() => updateQuantity(item.id, item.quantity - 1)}>-</button>
                      <button className="btn btn-sm btn-outline-dark disabled">{item.quantity}</button>
                      <button className="btn btn-sm btn-outline-dark" onClick={() => updateQuantity(item.id, item.quantity + 1)}>+</button>
                    </div>
                    <span className="fw-bold">₹{(item.product.price * item.quantity).toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="p-3 border-top bg-white">
          <div className="d-flex justify-content-between mb-2 flex-wrap gap-2">
            <button className="btn btn-secondary w-40 w-md-auto" data-bs-dismiss="offcanvas"> Continue Shopping </button>
            <button className="btn btn-success w-40 w-md-auto" onClick={handleCheckout}> Proceed To Checkout </button>
          </div>
          <div className="text-end fw-bold fs-5">Total: ₹{totalAmount.toFixed(2)}</div>
        </div>
      </div>
    </div>
  );
}
