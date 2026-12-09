
/* =====================================================
   ECA GLOW BEAUTY
   Aplikasi Toko Skincare Online
   Database: Supabase
   ===================================================== */


/* =====================================================
   1. KONEKSI SUPABASE
   ===================================================== */

const { createClient } = supabase;

const db = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);


/* =====================================================
   2. VARIABEL GLOBAL
   ===================================================== */

const $ = (selector) => document.querySelector(selector);

let currentUser = null;
let currentProfile = null;
let products = [];
let categories = [];
let registerMode = false;

const CART_KEY = "ecaglow_cart";

const STATUS = {
  menunggu_pembayaran: "Menunggu pembayaran",
  dikemas: "Sedang dikemas",
  dikirim: "Sedang dikirim",
  selesai: "Selesai",
  batal: "Dibatalkan"
};


/* =====================================================
   3. FUNGSI BANTU
   ===================================================== */

function rupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value || 0));
}

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showMessage(message, type = "error") {
  const el = $("#loginMsg");

  if (!el) return;

  el.textContent = message;
  el.style.color = type === "success" ? "green" : "red";
}

function toast(message) {
  alert(message);
}

function getCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
}

function formatDate(date) {
  if (!date) return "-";

  return new Date(date).toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function statusLabel(status) {
  return STATUS[status] || status || "-";
}

function isAdmin() {
  return currentProfile?.role === "admin";
}

function requireLogin() {
  if (!currentUser || !currentProfile) {
    toast("Silakan login terlebih dahulu.");
    return false;
  }

  return true;
}

function requireAdmin() {
  if (!requireLogin()) return false;

  if (!isAdmin()) {
    toast("Akses ditolak! Khusus administrator.");
    return false;
  }

  return true;
}


/* =====================================================
   4. TAMPILAN LOGIN DAN APLIKASI
   ===================================================== */

function setLoggedIn(user, profile) {
  currentUser = user;
  currentProfile = profile;

  const loggedIn = !!user && !!profile;

  $("#loginView").hidden = loggedIn;
  $("#appView").hidden = !loggedIn;

  if (!loggedIn) {
    return;
  }

  $("#userLabel").textContent =
    profile.nama_lengkap || user.email;

  buildTabs();

  if (isAdmin()) {
    showView("dashboard");
  } else {
    showView("katalog");
  }
}


function buildTabs() {
  const tabs = $("#tabs");

  if (!tabs) return;

  const items = isAdmin()
    ? [
        ["dashboard", "Dashboard"],
        ["produk", "Produk"],
        ["adminpesanan", "Kelola Pesanan"]
      ]
    : [
        ["katalog", "Katalog"],
        ["keranjang", "Keranjang"],
        ["pesanan", "Pesanan Saya"]
      ];

  tabs.innerHTML = items.map(([view, label]) => `
    <button
      class="tab"
      type="button"
      data-view="${view}">
      ${label}
    </button>
  `).join("");
}


/* =====================================================
   5. PEMBATASAN AKSES HALAMAN
   ===================================================== */

function showView(view) {

  if (!requireLogin()) return;

  const adminViews = [
    "dashboard",
    "produk",
    "adminpesanan"
  ];

  const customerViews = [
    "katalog",
    "keranjang",
    "pesanan"
  ];

  const allowedViews = isAdmin()
    ? adminViews
    : customerViews;

  if (!allowedViews.includes(view)) {
    toast("Akses ditolak! Kamu tidak memiliki izin.");

    view = isAdmin()
      ? "dashboard"
      : "katalog";
  }

  document.querySelectorAll(".view").forEach((el) => {
    el.hidden = true;
  });

  const target = $("#v-" + view);

  if (!target) return;

  target.hidden = false;

  document.querySelectorAll("[data-view]").forEach((btn) => {
    btn.classList.toggle(
      "active",
      btn.dataset.view === view
    );
  });

  const loaders = {
    katalog: loadCatalog,
    keranjang: renderCart,
    pesanan: loadMyOrders,
    dashboard: loadDashboard,
    produk: loadProducts,
    adminpesanan: loadAdminOrders
  };

  if (loaders[view]) {
    loaders[view]();
  }
}


/* =====================================================
   6. MEMULIHKAN SESSION LOGIN
   ===================================================== */

async function getProfile(userId) {
  const { data, error } = await db
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;

  return data;
}


async function restoreSession() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error(error);
    return;
  }

  const session = data.session;

  if (!session) {
    setLoggedIn(null, null);
    return;
  }

  try {
    let profile = null;

    for (let i = 0; i < 5; i++) {
      profile = await getProfile(session.user.id);

      if (profile) break;

      await new Promise((resolve) =>
        setTimeout(resolve, 500)
      );
    }

    if (!profile) {
      setLoggedIn(null, null);

      await db.auth.signOut();

      showMessage(
        "Profil akun belum tersedia. Silakan hubungi administrator."
      );

      return;
    }

    setLoggedIn(session.user, profile);

  } catch (err) {
    console.error("Gagal memuat profil:", err);

    setLoggedIn(null, null);

    await db.auth.signOut();

    showMessage(
      "Tidak dapat memuat profil: " + err.message
    );
  }
}


/* =====================================================
   7. GANTI MODE LOGIN DAN DAFTAR
   ===================================================== */

$("#switchBtn").addEventListener("click", () => {
  registerMode = !registerMode;

  $("#nameWrap").hidden = !registerMode;

  $("#loginBtn").textContent =
    registerMode ? "Daftar" : "Masuk";

  $("#switchBtn").textContent =
    registerMode ? "Sudah punya akun" : "Daftar akun";

  $("#loginPass").autocomplete =
    registerMode ? "new-password" : "current-password";

  showMessage("");
});


/* =====================================================
   8. LOGIN DAN PENDAFTARAN
   ===================================================== */

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const nama = $("#regName").value.trim();

  const email = $("#loginEmail")
    .value.trim()
    .toLowerCase();

  const password = $("#loginPass").value;

  const btn = $("#loginBtn");

  if (!email || !password) {
    showMessage("Email dan kata sandi wajib diisi.");
    return;
  }

  if (password.length < 6) {
    showMessage("Kata sandi minimal 6 karakter.");
    return;
  }

  if (registerMode && !nama) {
    showMessage("Nama lengkap wajib diisi.");
    return;
  }

  const emailValid =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  if (!emailValid) {
    showMessage("Masukkan alamat email yang valid.");
    return;
  }

  btn.disabled = true;
  btn.textContent = "Memproses...";

  try {

    if (registerMode) {

      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
          data: {
            nama: nama
          }
        }
      });

      if (error) throw error;

      if (data.session) {

        showMessage(
          "Pendaftaran berhasil! Selamat datang di Eca Glow.",
          "success"
        );

        await restoreSession();

      } else {

        showMessage(
          "Akun berhasil dibuat. Silakan periksa email jika konfirmasi diperlukan."
        );
      }

    } else {

      const { data, error } = await db.auth
        .signInWithPassword({
          email,
          password
        });

      if (error) throw error;

      if (data.session) {
        showMessage("Login berhasil!", "success");

        await restoreSession();
      }
    }

  } catch (error) {
    console.error("Auth error:", error);

    showMessage(error.message || "Terjadi kesalahan.");

  } finally {
    btn.disabled = false;

    btn.textContent = registerMode
      ? "Daftar"
      : "Masuk";
  }
});


/* =====================================================
   9. LOGOUT
   ===================================================== */

$("#logoutBtn").addEventListener("click", async () => {
  const yakin = confirm(
    "Apakah kamu yakin ingin keluar?"
  );

  if (!yakin) return;

  const { error } = await db.auth.signOut();

  if (error) {
    toast(error.message);
    return;
  }

  currentUser = null;
  currentProfile = null;

  setLoggedIn(null, null);

  showMessage("Kamu berhasil keluar.", "success");
});


/* =====================================================
   10. MENGAMBIL KATEGORI
   ===================================================== */

async function loadCategories() {
  const { data, error } = await db
    .from("categories")
    .select("*")
    .order("id");

  if (error) {
    console.error(error);
    toast("Gagal memuat kategori.");
    return [];
  }

  categories = data || [];

  return categories;
}


/* =====================================================
   11. KATALOG PRODUK
   ===================================================== */

async function loadCatalog() {
  if (!requireLogin()) return;

  const { data, error } = await db
    .from("products")
    .select(`
      *,
      categories(nama_kategori)
    `)
    .order("id", { ascending: false });

  if (error) {
    console.error(error);
    toast("Gagal memuat produk.");
    return;
  }

  products = data || [];

  await loadCategories();

  const filter = $("#catFilter");

  filter.innerHTML =
    `<option value="">Semua kategori</option>` +
    categories.map((cat) => `
      <option value="${cat.id}">
        ${esc(cat.nama_kategori)}
      </option>
    `).join("");

  renderCatalog();
}


function renderCatalog() {
  if (!requireLogin()) return;

  const keyword = $("#search").value.toLowerCase();

  const categoryId = $("#catFilter").value;

  const filtered = products.filter((product) => {
    const cocokNama =
      product.nama_produk.toLowerCase().includes(keyword);

    const cocokKategori =
      !categoryId ||
      String(product.category_id) === categoryId;

    return cocokNama && cocokKategori;
  });

  $("#grid").innerHTML = filtered.length
    ? filtered.map((product) => `
      <div class="card product-card">
        <img
          src="${esc(product.gambar_url || "images/no-image.png")}"
          alt="${esc(product.nama_produk)}"
          onerror="this.onerror=null; this.style.display='none'">

        <h3>${esc(product.nama_produk)}</h3>

        <p>
          ${esc(product.categories?.nama_kategori || "Skincare")}
        </p>

        <strong>${rupiah(product.harga)}</strong>

        <p>Stok: ${product.stok}</p>

        <button
          class="btn"
          data-act="add-cart"
          data-id="${product.id}"
          ${product.stok <= 0 ? "disabled" : ""}>
          Tambah ke keranjang
        </button>
      </div>
    `).join("")
    : "<p>Produk tidak ditemukan.</p>";
}


$("#search").addEventListener("input", renderCatalog);

$("#catFilter").addEventListener("change", renderCatalog);


/* =====================================================
   12. KERANJANG BELANJA
   ===================================================== */

function addToCart(productId) {
  if (!requireLogin()) return;

  if (isAdmin()) {
    toast("Admin tidak menggunakan keranjang pelanggan.");
    return;
  }

  const product = products.find(
    (p) => p.id === Number(productId)
  );

  if (!product) {
    toast("Produk tidak ditemukan.");
    return;
  }

  if (product.stok <= 0) {
    toast("Stok produk habis.");
    return;
  }

  const cart = getCart();

  const existing = cart.find(
    (item) => item.product_id === product.id
  );

  if (existing) {
    if (existing.qty >= product.stok) {
      toast("Jumlah melebihi stok tersedia.");
      return;
    }

    existing.qty++;
  } else {
    cart.push({
      product_id: product.id,
      qty: 1
    });
  }

  saveCart(cart);

  toast("Produk berhasil ditambahkan ke keranjang.");
}


function renderCart() {
  if (!requireLogin() || isAdmin()) return;

  const cart = getCart();

  let total = 0;

  if (!cart.length) {
    $("#cartBox").innerHTML =
      "<p>Keranjang belanja masih kosong.</p>";

    $("#cartTotal").textContent = rupiah(0);

    return;
  }

  $("#cartBox").innerHTML = cart.map((item) => {
    const product = products.find(
      (p) => p.id === item.product_id
    );

    if (!product) return "";

    const subtotal = product.harga * item.qty;

    total += subtotal;

    return `
      <div class="cart-item">
        <h3>${esc(product.nama_produk)}</h3>

        <p>${rupiah(product.harga)}</p>

        <button
          class="btn alt sm"
          data-act="minus-cart"
          data-id="${product.id}">
          -
        </button>

        <strong>${item.qty}</strong>

        <button
          class="btn alt sm"
          data-act="plus-cart"
          data-id="${product.id}">
          +
        </button>

        <button
          class="btn alt sm"
          data-act="remove-cart"
          data-id="${product.id}">
          Hapus
        </button>

        <p>Subtotal: ${rupiah(subtotal)}</p>
      </div>
      <hr>
    `;
  }).join("");

  $("#cartTotal").textContent = rupiah(total);

  if (currentProfile?.alamat) {
    $("#address").value = currentProfile.alamat;
  }
}


async function changeCart(productId, action) {
  if (!requireLogin() || isAdmin()) return;

  const cart = getCart();

  const item = cart.find(
    (i) => i.product_id === Number(productId)
  );

  if (!item) return;

  const product = products.find(
    (p) => p.id === Number(productId)
  );

  if (action === "plus") {
    if (product && item.qty < product.stok) {
      item.qty++;
    } else {
      toast("Stok tidak mencukupi.");
    }
  }

  if (action === "minus") {
    item.qty--;

    if (item.qty <= 0) {
      const index = cart.indexOf(item);
      cart.splice(index, 1);
    }
  }

  if (action === "remove") {
    const index = cart.indexOf(item);
    cart.splice(index, 1);
  }

  saveCart(cart);

  renderCart();
}


/* =====================================================
   13. CHECKOUT / MEMBUAT PESANAN
   ===================================================== */

$("#orderBtn").addEventListener("click", async () => {
  if (!requireLogin() || isAdmin()) return;

  const cart = getCart();

  const alamat = $("#address").value.trim();

  const metode = $("#payMethod").value;

  if (!cart.length) {
    toast("Keranjang masih kosong.");
    return;
  }

  if (!alamat) {
    toast("Masukkan alamat pengiriman.");
    return;
  }

  if (!metode) {
    toast("Pilih metode pembayaran.");
    return;
  }

  const btn = $("#orderBtn");

  btn.disabled = true;
  btn.textContent = "Memproses pesanan...";

  try {
    const items = cart.map((item) => ({
      product_id: item.product_id,
      qty: item.qty
    }));

    const { data, error } = await db.rpc("buat_pesanan", {
      p_alamat: alamat,
      p_metode: metode,
      p_items: items
    });

    if (error) throw error;

    saveCart([]);

    toast(
      "Pesanan berhasil dibuat. Nomor pesanan: " + data
    );

    await loadCatalog();

    showView("pesanan");

  } catch (error) {
    console.error(error);

    toast("Gagal membuat pesanan: " + error.message);

  } finally {
    btn.disabled = false;
    btn.textContent = "Buat pesanan";
  }
});


/* =====================================================
   14. PESANAN PELANGGAN
   ===================================================== */

async function loadMyOrders() {
  if (!requireLogin() || isAdmin()) return;

  const { data, error } = await db
    .from("orders")
    .select("*")
    .eq("user_id", currentUser.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(error);

    $("#orderList").innerHTML =
      "<p>Gagal memuat pesanan.</p>";

    return;
  }

  if (!data.length) {
    $("#orderList").innerHTML =
      "<p>Kamu belum memiliki pesanan.</p>";

    return;
  }

  const orderIds = data.map((order) => order.id);

  const { data: items } = await db
    .from("order_items")
    .select(`
      *,
      products(nama_produk)
    `)
    .in("order_id", orderIds);

  const { data: payments } = await db
    .from("payments")
    .select("*")
    .in("order_id", orderIds);

  $("#orderList").innerHTML = data.map((order) => {
    const orderItems = (items || []).filter(
      (item) => item.order_id === order.id
    );

    const payment = (payments || []).find(
      (p) => p.order_id === order.id
    );

    return `
      <div class="card order-card">
        <h3>Pesanan #${order.id}</h3>

        <p>Tanggal: ${formatDate(order.created_at)}</p>

        <p>Status:
          <strong>${statusLabel(order.status)}</strong>
        </p>

        <p>Alamat: ${esc(order.alamat_kirim)}</p>

        <h4>Detail produk</h4>

        ${orderItems.map((item) => `
          <p>
            ${esc(item.products?.nama_produk || "Produk")}
            x ${item.qty}
            - ${rupiah(item.harga_satuan * item.qty)}
          </p>
        `).join("")}

        <h3>Total: ${rupiah(order.total_harga)}</h3>

        <p>Status pembayaran:
          ${esc(payment?.status || "menunggu")}
        </p>

        ${
          payment?.status !== "valid" &&
          order.status !== "batal"
            ? `
              <label>Upload bukti pembayaran</label>

              <input
                type="file"
                id="proof-${order.id}"
                accept="image/*">

              <button
                class="btn"
                data-act="upload-proof"
                data-id="${order.id}">
                Kirim bukti pembayaran
              </button>
            `
            : ""
        }
      </div>
    `;
  }).join("");
}


/* =====================================================
   15. UPLOAD BUKTI PEMBAYARAN
   ===================================================== */

async function uploadProof(orderId) {
  if (!requireLogin() || isAdmin()) return;

  const input = $("#proof-" + orderId);

  const file = input?.files?.[0];

  if (!file) {
    toast("Pilih gambar bukti pembayaran terlebih dahulu.");
    return;
  }

  if (!file.type.startsWith("image/")) {
    toast("File harus berupa gambar.");
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    toast("Ukuran gambar maksimal 5 MB.");
    return;
  }

  try {
    const extension = file.name.split(".").pop();

    const path =
      `${currentUser.id}/${orderId}/${Date.now()}.${extension}`;

    const { error: uploadError } = await db.storage
      .from("bukti-bayar")
      .upload(path, file, {
        upsert: true
      });

    if (uploadError) throw uploadError;

    const { error: rpcError } = await db.rpc("kirim_bukti", {
      p_order_id: orderId,
      p_path: path
    });

    if (rpcError) throw rpcError;

    toast("Bukti pembayaran berhasil dikirim.");

    loadMyOrders();

  } catch (error) {
    console.error(error);

    toast("Upload gagal: " + error.message);
  }
}


/* =====================================================
   16. DASHBOARD ADMIN
   ===================================================== */

async function loadDashboard() {
  if (!requireAdmin()) return;

  try {
    const { data: orders, error: orderError } = await db
      .from("orders")
      .select("*");

    if (orderError) throw orderError;

    const { data: productsData, error: productError } = await db
      .from("products")
      .select("*");

    if (productError) throw productError;

    const { data: payments, error: paymentError } = await db
      .from("payments")
      .select("*");

    if (paymentError) throw paymentError;

    const verifiedPayments = (payments || [])
      .filter((p) => p.status === "valid");

    const verifiedOrderIds = verifiedPayments.map(
      (p) => p.order_id
    );

    const sales = (orders || [])
      .filter((o) => verifiedOrderIds.includes(o.id))
      .reduce(
        (sum, o) => sum + Number(o.total_harga),
        0
      );

    const waiting = (payments || [])
      .filter((p) => p.status === "menunggu").length;

    const lowStock = (productsData || [])
      .filter((p) => p.stok <= 5).length;

    $("#st1").textContent = rupiah(sales);
    $("#st2").textContent = orders.length;
    $("#st3").textContent = waiting;
    $("#st4").textContent = lowStock;

    const recent = [...(orders || [])]
      .sort((a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
      )
      .slice(0, 5);

    $("#recentTable").innerHTML = `
      <tr>
        <th>ID</th>
        <th>Total</th>
        <th>Status</th>
        <th>Tanggal</th>
      </tr>

      ${recent.map((order) => `
        <tr>
          <td>#${order.id}</td>
          <td>${rupiah(order.total_harga)}</td>
          <td>${statusLabel(order.status)}</td>
          <td>${formatDate(order.created_at)}</td>
        </tr>
      `).join("")}
    `;

  } catch (error) {
    console.error(error);

    toast("Dashboard gagal dimuat: " + error.message);
  }
}


/* =====================================================
   17. MANAJEMEN PRODUK ADMIN
   ===================================================== */

async function loadProducts() {
  if (!requireAdmin()) return;

  await loadCategories();

  const { data, error } = await db
    .from("products")
    .select(`
      *,
      categories(nama_kategori)
    `)
    .order("id", { ascending: false });

  if (error) {
    console.error(error);
    toast("Gagal memuat produk.");
    return;
  }

  products = data || [];

  $("#pCat").innerHTML = categories.map((cat) => `
    <option value="${cat.id}">
      ${esc(cat.nama_kategori)}
    </option>
  `).join("");

  $("#productTable").innerHTML = `
    <tr>
      <th>Nama Produk</th>
      <th>Harga</th>
      <th>Stok</th>
      <th>Kategori</th>
      <th>Aksi</th>
    </tr>

    ${products.map((product) => `
      <tr>
        <td>${esc(product.nama_produk)}</td>
        <td>${rupiah(product.harga)}</td>
        <td>${product.stok}</td>
        <td>${esc(product.categories?.nama_kategori || "-")}</td>
        <td>
          <button
            class="btn sm"
            data-act="edit-product"
            data-id="${product.id}">
            Edit
          </button>

          <button
            class="btn alt sm"
            data-act="delete-product"
            data-id="${product.id}">
            Hapus
          </button>
        </td>
      </tr>
    `).join("")}
  `;
}


/* =====================================================
   18. SIMPAN PRODUK
   ===================================================== */

$("#productForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  if (!requireAdmin()) return;

  const id = $("#pId").value;

  const product = {
    nama_produk: $("#pName").value.trim(),

    category_id: $("#pCat").value
      ? Number($("#pCat").value)
      : null,

    harga: Number($("#pPrice").value),
    stok: Number($("#pStock").value),

    gambar_url: $("#pImg").value.trim() || null,
    deskripsi: $("#pDesc").value.trim()
  };

  if (!product.nama_produk) {
    toast("Nama produk wajib diisi.");
    return;
  }

  if (product.harga < 0 || product.stok < 0) {
    toast("Harga dan stok tidak boleh negatif.");
    return;
  }

  try {
    let result;

    if (id) {
      result = await db
        .from("products")
        .update(product)
        .eq("id", Number(id));
    } else {
      result = await db
        .from("products")
        .insert(product);
    }

    if (result.error) throw result.error;

    toast("Produk berhasil disimpan.");

    resetProductForm();

    loadProducts();

  } catch (error) {
    console.error(error);

    toast("Gagal menyimpan produk: " + error.message);
  }
});


/* =====================================================
   19. EDIT PRODUK
   ===================================================== */

function editProduct(productId) {
  if (!requireAdmin()) return;

  const product = products.find(
    (p) => p.id === Number(productId)
  );

  if (!product) return;

  $("#pId").value = product.id;
  $("#pName").value = product.nama_produk;
  $("#pCat").value = product.category_id || "";
  $("#pPrice").value = product.harga;
  $("#pStock").value = product.stok;
  $("#pImg").value = product.gambar_url || "";
  $("#pDesc").value = product.deskripsi || "";

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}


function resetProductForm() {
  $("#productForm").reset();
  $("#pId").value = "";
}


$("#pReset").addEventListener("click", resetProductForm);


/* =====================================================
   20. HAPUS PRODUK
   ===================================================== */

async function deleteProduct(productId) {
  if (!requireAdmin()) return;

  const yakin = confirm(
    "Apakah kamu yakin ingin menghapus produk ini?"
  );

  if (!yakin) return;

  const { error } = await db
    .from("products")
    .delete()
    .eq("id", Number(productId));

  if (error) {
    toast("Gagal menghapus produk: " + error.message);
    return;
  }

  toast("Produk berhasil dihapus.");

  loadProducts();
}


/* =====================================================
   21. KELOLA PESANAN ADMIN
   ===================================================== */

async function loadAdminOrders() {
  if (!requireAdmin()) return;

  try {
    const { data: orders, error } = await db
      .from("orders")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    if (!orders.length) {
      $("#adminOrderList").innerHTML =
        "<p>Belum ada pesanan masuk.</p>";

      return;
    }

    const orderIds = orders.map((o) => o.id);

    const { data: profiles, error: profileError } = await db
      .from("profiles")
      .select("*");

    if (profileError) throw profileError;

    const { data: items, error: itemError } = await db
      .from("order_items")
      .select(`
        *,
        products(nama_produk)
      `)
      .in("order_id", orderIds);

    if (itemError) throw itemError;

    const { data: payments, error: paymentError } = await db
      .from("payments")
      .select("*")
      .in("order_id", orderIds);

    if (paymentError) throw paymentError;

    $("#adminOrderList").innerHTML = orders.map((order) => {
      const profile = profiles.find(
        (p) => p.id === order.user_id
      );

      const orderItems = items.filter(
        (i) => i.order_id === order.id
      );

      const payment = payments.find(
        (p) => p.order_id === order.id
      );

      return `
        <div class="card">
          <h3>Pesanan #${order.id}</h3>

          <p>Pelanggan:
            ${esc(profile?.nama_lengkap || "Pelanggan")}
          </p>

          <p>Alamat:
            ${esc(order.alamat_kirim)}
          </p>

          <p>Tanggal:
            ${formatDate(order.created_at)}
          </p>

          <p>Status pesanan:
            <strong>${statusLabel(order.status)}</strong>
          </p>

          <h4>Produk:</h4>

          ${orderItems.map((item) => `
            <p>
              ${esc(item.products?.nama_produk || "Produk")}
              x ${item.qty}
            </p>
          `).join("")}

          <h3>Total: ${rupiah(order.total_harga)}</h3>

          <p>Status pembayaran:
            ${esc(payment?.status || "menunggu")}
          </p>

          <p>Metode pembayaran:
            ${esc(payment?.metode || "-")}
          </p>

          <button
            class="btn sm"
            data-act="view-proof"
            data-id="${order.id}">
            Lihat bukti
          </button>

          <button
            class="btn sm"
            data-act="verify-payment"
            data-id="${order.id}">
            Verifikasi
          </button>

          <button
            class="btn alt sm"
            data-act="reject-payment"
            data-id="${order.id}">
            Tolak pembayaran
          </button>

          <label>Ubah status pesanan</label>

          <select id="status-${order.id}">
            ${Object.entries(STATUS).map(([key, label]) => `
              <option
                value="${key}"
                ${order.status === key ? "selected" : ""}>
                ${label}
              </option>
            `).join("")}
          </select>

          <button
            class="btn sm"
            data-act="update-order"
            data-id="${order.id}">
            Simpan status
          </button>
        </div>
      `;
    }).join("");

  } catch (error) {
    console.error(error);

    toast("Gagal memuat pesanan: " + error.message);
  }
}


/* =====================================================
   22. LIHAT BUKTI PEMBAYARAN
   ===================================================== */

async function viewProof(orderId) {
  if (!requireAdmin()) return;

  const { data: payment, error } = await db
    .from("payments")
    .select("bukti_url")
    .eq("order_id", Number(orderId))
    .maybeSingle();

  if (error) {
    toast(error.message);
    return;
  }

  if (!payment?.bukti_url) {
    toast("Pelanggan belum mengirim bukti pembayaran.");
    return;
  }

  const { data, error: storageError } = await db.storage
    .from("bukti-bayar")
    .createSignedUrl(payment.bukti_url, 300);

  if (storageError) {
    toast("Tidak dapat membuka bukti: " + storageError.message);
    return;
  }

  window.open(data.signedUrl, "_blank");
}


/* =====================================================
   23. VERIFIKASI PEMBAYARAN
   ===================================================== */

async function verifyPayment(orderId) {
  if (!requireAdmin()) return;

  if (!confirm("Verifikasi pembayaran pesanan ini?")) {
    return;
  }

  const { error } = await db
    .from("payments")
    .update({
      status: "valid"
    })
    .eq("order_id", Number(orderId));

  if (error) {
    toast("Gagal memverifikasi: " + error.message);
    return;
  }

  toast("Pembayaran berhasil diverifikasi.");

  loadAdminOrders();
  loadDashboard();
}


/* =====================================================
   24. TOLAK PEMBAYARAN
   ===================================================== */

async function rejectPayment(orderId) {
  if (!requireAdmin()) return;

  if (!confirm("Tolak pembayaran pesanan ini?")) {
    return;
  }

  const { error } = await db
    .from("payments")
    .update({
      status: "ditolak"
    })
    .eq("order_id", Number(orderId));

  if (error) {
    toast("Gagal menolak pembayaran: " + error.message);
    return;
  }

  toast("Pembayaran ditolak.");

  loadAdminOrders();
}


/* =====================================================
   25. UBAH STATUS PESANAN
   ===================================================== */

async function updateOrderStatus(orderId) {
  if (!requireAdmin()) return;

  const select = $("#status-" + orderId);

  if (!select) return;

  const status = select.value;

  const { error } = await db
    .from("orders")
    .update({
      status: status
    })
    .eq("id", Number(orderId));

  if (error) {
    toast("Gagal mengubah status: " + error.message);
    return;
  }

  toast("Status pesanan berhasil diperbarui.");

  loadAdminOrders();
  loadDashboard();
}


/* =====================================================
   26. EVENT TOMBOL APLIKASI
   ===================================================== */

document.addEventListener("click", async (e) => {

  const tab = e.target.closest("[data-view]");

  if (tab) {
    if (!requireLogin()) return;

    showView(tab.dataset.view);

    return;
  }

  const button = e.target.closest("[data-act]");

  if (!button) return;

  const action = button.dataset.act;
  const id = button.dataset.id;

  switch (action) {

    case "add-cart":
      addToCart(id);
      break;

    case "plus-cart":
      await changeCart(id, "plus");
      break;

    case "minus-cart":
      await changeCart(id, "minus");
      break;

    case "remove-cart":
      await changeCart(id, "remove");
      break;

    case "upload-proof":
      await uploadProof(id);
      break;

    case "edit-product":
      editProduct(id);
      break;

    case "delete-product":
      await deleteProduct(id);
      break;

    case "view-proof":
      await viewProof(id);
      break;

    case "verify-payment":
      await verifyPayment(id);
      break;

    case "reject-payment":
      await rejectPayment(id);
      break;

    case "update-order":
      await updateOrderStatus(id);
      break;
  }
});


/* =====================================================
   27. PERUBAHAN SESSION SUPABASE
   ===================================================== */

db.auth.onAuthStateChange((event, session) => {

  if (event === "SIGNED_OUT") {
    currentUser = null;
    currentProfile = null;

    setLoggedIn(null, null);
  }

});


/* =====================================================
   28. INISIALISASI APLIKASI
   ===================================================== */

async function initApp() {
  $("#loginView").hidden = false;
  $("#appView").hidden = true;

  try {
    await restoreSession();

  } catch (error) {
    console.error("Inisialisasi gagal:", error);

    showMessage("Gagal memulai aplikasi.");
  }
}

initApp();


/* =====================================================
   AKHIR FILE APP.JS
   ECA GLOW BEAUTY
   ===================================================== */
