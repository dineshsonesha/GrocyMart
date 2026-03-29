import React, { useEffect, useState, useContext } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { UserContext } from '../../UserContext';
import Swal from 'sweetalert2';

export default function ProductDetail() {
  const { productId } = useParams();
  const [product, setProduct] = useState(null);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const { user } = useContext(UserContext);
  const navigate = useNavigate();
  const api = process.env.REACT_APP_BACKEND_API;

  const getProductById = async (productId) => {
    try {
      setIsLoading(true);
      setError(null);
      const response = await fetch(`${api}/products/${productId}`);
      if (!response.ok) {
        setError('Unable to load product details.');
        setProduct(null);
        return;
      }
      const responseObject = await response.json();
      if (!responseObject?.data) {
        setError('Product not found.');
        setProduct(null);
        return;
      }
      setProduct(responseObject.data);
      getRelatedProducts(responseObject.data.category.id, responseObject.data.id);
    } catch (error) {
      setError('Unable to connect to server.');
      setProduct(null);
    } finally {
      setIsLoading(false);
    }
  };

  const getRelatedProducts = async (categoryId, currentProductId) => {
    try {
      const response = await fetch(`${api}/products/categories/${categoryId}`);
      if (!response.ok) {
        setRelatedProducts([]);
        return;
      }
      const responseObject = await response.json();
      const filtered = (responseObject.data || []).filter(product => product.id !== currentProductId);
      setRelatedProducts(filtered.slice(0, 5));
    } catch (error) {
      setRelatedProducts([]);
    }
  };

  const handleAddToCart = async (productId) => {
    if (!user) {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'warning',
        title: 'Please login first!',
        showConfirmButton: false,
        timer: 1500,
        timerProgressBar: true,
      });
      navigate("/login");
      return;
    }
    const response = await fetch(`${api}/cart/add?userId=${user.id}&productId=${productId}&quantity=1`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    const result = await response.json();
    if (response.ok) {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Product added to cart',
        showConfirmButton: false,
        timer: 1500,
        timerProgressBar: true,
      });
    window.dispatchEvent(new Event("cartUpdated"));
    } else {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'error',
        title: result.message || 'Something went wrong',
        showConfirmButton: false,
        timer: 2000,
        timerProgressBar: true,
      });
    }
  };

  const loadRazorpayScript = () => {
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleBuyNow = async (productId) => {
    if (!user) {
      Swal.fire({
        toast: true, position: 'top-end', icon: 'warning', title: 'Please login first!',
        showConfirmButton: false, timer: 1500, timerProgressBar: true,
      });
      navigate("/login");
      return;
    }

    const res = await loadRazorpayScript();
    if (!res) {
      Swal.fire("Error", "Razorpay SDK failed to load. Are you online?", "error");
      return;
    }

    try {
      // 1. Create Direct Order
      const quantity = 1; // Default to 1 for Buy Now
      const response = await fetch(`${api}/razorpay/create-direct-order?userId=${user.id}&productId=${productId}&quantity=${quantity}`, { method: 'POST' });
      if (!response.ok) {
        Swal.fire('Error', 'Failed to create order for this product.', 'error');
        return;
      }
      const orderData = await response.json();

      // 2. Open Razorpay Checkout Modal
      const options = {
        key: 'rzp_test_RTHUaWxS96gPE2', // Enter the Key ID
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'GrocyMart',
        description: 'Buy Now Transaction',
        order_id: orderData.orderId,
        handler: async function (paymentResponse) {
          // 3. Verify Payment and Place Order
          const verifyResponse = await fetch(`${api}/razorpay/verify-direct-payment?userId=${user.id}&productId=${productId}&quantity=${quantity}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              razorpay_payment_id: paymentResponse.razorpay_payment_id,
              razorpay_order_id: paymentResponse.razorpay_order_id,
              razorpay_signature: paymentResponse.razorpay_signature
            })
          });

          if (verifyResponse.ok) {
            Swal.fire({ toast: true, icon: 'success', title: 'Order placed successfully!', position: 'top-end', showConfirmButton: false, timer: 1500 });
            navigate('/orders'); // Or wherever order history is
          } else {
            Swal.fire('Error', 'Payment verification failed', 'error');
          }
        },
        prefill: {
          name: user.name || '',
          email: user.email || '',
        },
        theme: {
          color: '#ffc107'
        }
      };

      const rzp1 = new window.Razorpay(options);
      rzp1.on('payment.failed', function (paymentResponse){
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

  useEffect(() => {
    getProductById(productId);
  }, [productId]);

  if (isLoading) return <div className="text-center my-5">Loading product details...</div>;
  if (error) return <div className="text-center my-5">{error}</div>;
  if (!product) return <div className="text-center my-5">Product not found.</div>;

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-md-10">
          <div className="row shadow rounded-4 p-4 g-4 align-items-start bg-white">
            <div className="col-md-6 text-center">
              <img src={product.imageUrl} alt={product.title} className="img-fluid rounded shadow-sm border" style={{ maxHeight: "400px", objectFit: "contain" }} />
            </div>
            <div className="col-md-6">
              <span className="badge bg-success mb-2 px-3 py-2">{product.category.name}</span>
              <h2 className="mb-3 fw-bold">{product.title}</h2>
              <h4 className="text-success mb-3">₹{product.price} <small className="text-muted">/ {product.unit}</small></h4>
              <p className="mb-3">{product.description}</p>
              <p className="mb-4"><strong>Stock Available:</strong> {product.stock} {product.unit}</p>
              <div className="d-flex gap-3">
                <button className="btn btn-warning px-4" onClick={() => handleBuyNow(product.id)}>
                  <i className="bi bi-lightning-charge me-2"></i> Buy Now
                </button>
                <button className="btn btn-success px-4" onClick={() => handleAddToCart(product.id)} data-bs-toggle="offcanvas" data-bs-target="#cartOffcanvas">
                  <i className="bi bi-cart me-2"></i> Add to Cart
                </button>
                <button className="btn btn-outline-secondary"><i className="bi bi-share me-1"></i></button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="row justify-content-center text-center mb-5 mt-5">
        <div className="col-md-10 d-flex justify-content-around flex-wrap gap-4">
          <div className="card p-3 shadow-sm" style={{ width: "250px" }}>
            <i className="bi bi-truck fs-1 text-success"></i>
            <h6 className="mt-2">Free Delivery</h6>
            <p className="small text-muted">On orders above ₹500</p>
          </div>
          <div className="card p-3 shadow-sm" style={{ width: "250px" }}>
            <i className="bi bi-arrow-repeat fs-1 text-primary"></i>
            <h6 className="mt-2">Easy Returns</h6>
            <p className="small text-muted">7-day hassle-free return policy</p>
          </div>
          <div className="card p-3 shadow-sm" style={{ width: "250px" }}>
            <i className="bi bi-shield-check fs-1 text-warning"></i>
            <h6 className="mt-2">100% Secure</h6>
            <p className="small text-muted">Safe & secure payment</p>
          </div>
        </div>
      </div>
      <div className="row g-4">
        <h4>Related Products</h4>
        {relatedProducts.map((product) => (
          <div className="col-6 col-sm-4 col-md-3 col-lg" style={{ flex: '0 0 20%', maxWidth: '20%' }} key={product.id}>
            <div className="card h-100 shadow-sm position-relative">
              <span className="badge bg-success position-absolute top-0 end-0 m-2 text-uppercase">{product.category.name}</span>
              <Link to={`/product/${product.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <img src={product.imageUrl} className="card-img-top" alt={product.title} style={{ height: '200px', objectFit: 'contain' }} />
              </Link>
              <div className="card-body text-center">
                <Link to={`/product/${product.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                  <h5 className="card-title">{product.title}</h5>
                </Link>
                <p className="card-text"> ₹{product.price}/{product.unit}</p>
                <button className="btn btn-success w-100" onClick={() => handleAddToCart(product.id)} >Add to Cart</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
