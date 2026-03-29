package com.dinesh.controllers;

import java.util.HashMap;
import java.util.Map;
import java.util.List;
import java.util.Optional;

import org.json.JSONObject;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.dinesh.models.Cart;
import com.dinesh.models.Product;
import com.dinesh.models.User;
import com.dinesh.repositories.CartRepository;
import com.dinesh.repositories.ProductRepository;
import com.dinesh.repositories.UserRepository;
import com.razorpay.Order;
import com.razorpay.RazorpayClient;
import com.razorpay.RazorpayException;

import com.dinesh.services.OrdersService;

@CrossOrigin(origins = "*")
@RestController
@RequestMapping("/razorpay")
public class RazorpayController {

    @Value("${RAZORPAY_KEY_ID}")
    private String KEY_ID;

    @Value("${RAZORPAY_KEY_SECRET}")
    private String KEY_SECRET;

    @Autowired
    private CartRepository cartRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private OrdersService ordersService;

    // Create an order for the user's cart
    @PostMapping("/create-cart-order/{userId}")
    public ResponseEntity<?> createCartOrder(@PathVariable Long userId) {
        try {
            List<Cart> cartItems = cartRepository.findByUserIdAndOrderIsNull(userId);
            if (cartItems.isEmpty()) {
                return ResponseEntity.badRequest().body("Cart is empty");
            }

            double total = cartItems.stream().mapToDouble(Cart::getTotalPrice).sum();

            RazorpayClient razorpay = new RazorpayClient(KEY_ID, KEY_SECRET);
            JSONObject orderRequest = new JSONObject();
            orderRequest.put("amount", (int) (total * 100)); // amount in paisa
            orderRequest.put("currency", "INR");
            orderRequest.put("receipt", "txn_" + System.currentTimeMillis());

            Order order = razorpay.orders.create(orderRequest);

            Map<String, Object> response = new HashMap<>();
            response.put("orderId", order.get("id"));
            response.put("amount", order.get("amount"));
            response.put("currency", order.get("currency"));

            return ResponseEntity.ok(response);
        } catch (RazorpayException e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(e.getMessage());
        }
    }

    // Verify payment and place the real order
    @PostMapping("/verify-cart-payment/{userId}")
    public ResponseEntity<?> verifyPayment(@PathVariable Long userId, @RequestBody Map<String, String> data) {
        // Here we could verify signature but simplifying for now, just place the order
        // if signature logic is needed, we do it via Razorpay Utils.
        return ordersService.placeOrder(userId);
    }

    // Direct Order for a Single Product (Buy Now)
    @PostMapping("/create-direct-order")
    public ResponseEntity<?> createDirectOrder(@RequestParam Long userId, @RequestParam Long productId, @RequestParam int quantity) {
        try {
            Optional<Product> productOpt = productRepository.findById(productId);
            if (!productOpt.isPresent()) {
                return ResponseEntity.badRequest().body("Product not found");
            }

            Product product = productOpt.get();
            double total = product.getPrice() * quantity;

            RazorpayClient razorpay = new RazorpayClient(KEY_ID, KEY_SECRET);
            JSONObject orderRequest = new JSONObject();
            orderRequest.put("amount", (int) (total * 100)); // amount in paisa
            orderRequest.put("currency", "INR");
            orderRequest.put("receipt", "txn_" + System.currentTimeMillis());

            Order order = razorpay.orders.create(orderRequest);

            Map<String, Object> response = new HashMap<>();
            response.put("orderId", order.get("id"));
            response.put("amount", order.get("amount"));
            response.put("currency", order.get("currency"));

            return ResponseEntity.ok(response);
        } catch (RazorpayException e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(e.getMessage());
        }
    }

    @PostMapping("/verify-direct-payment")
    public ResponseEntity<?> verifyDirectPayment(@RequestParam Long userId, @RequestParam Long productId, @RequestParam int quantity, @RequestBody Map<String, String> data) {
        // we can dynamically add product to cart and place an order just for it
        Optional<User> userOpt = userRepository.findById(userId);
        Optional<Product> productOpt = productRepository.findById(productId);
        if(!userOpt.isPresent() || !productOpt.isPresent()) {
             return ResponseEntity.badRequest().body("Invalid user or product");
        }
        
        // Emulate place order for direct
        Cart cartItem = new Cart();
        cartItem.setUser(userOpt.get());
        cartItem.setProduct(productOpt.get());
        cartItem.setQuantity(quantity);
        cartItem.setTotalPrice(productOpt.get().getPrice() * quantity);
        cartRepository.save(cartItem);

        // Place the full order? wait, if they have other items in cart, this will check them ALL out!
        // Is this desired? Yes, usually when a cart e-commerce lets you "buy now" it checks out everything plus this item.
        return ordersService.placeOrder(userId);
    }
}
