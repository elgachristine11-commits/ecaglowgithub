
/* =====================================================
   ECA GLOW BEAUTY
   Aplikasi Toko Online Skincare
   JavaScript + Supabase
===================================================== */

const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (id) => document.getElementById(id);

let currentUser = null;
let products = [];
let registerMode = false;

const STATUS = {
  menunggu_pembayaran: "Menunggu pembayaran",
  dikemas: "Dikemas",
  dikirim: "Dikirim",
  selesai: "Selesai",
  batal: "Batal"
};

const rupiah = (n) =>
  "Rp " + Number(n || 0).toLocaleString("id-ID");

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

/* =====================================================
   PESAN DAN NOTIFIKASI
===================================================== */

function showMessage(id, message, isError = false) {
  const el = $(id);
  if (!el) return;

  el.textContent = message;
  el.classList.toggle("error", isError);
}

function toast(msg, err = false) {
  const t = document.createElement("div");

  t.className = "toast" + (err ? " err" : "");
  t.textContent = msg;

  document.body.appendChild(t);

  setTimeout(() => t.remove(), 3200);
}

/* =====================================================
   KERANJANG BELANJA
===================================================== */

const cart = {
  get() {
    return JSON.parse(
      localStorage.getItem("ecaglow_cart") || "[]"
    );
  },

  set(c) {
    localStorage.setItem(
      "ecaglow_cart",
      JSON.stringify(c)
    );
  },

  add(p) {
    if (!p || Number(p.stok) <= 0) {
      toast("Stok produk habis", true);
      return;
    }

    const c = this.get();
    const item = c.find((x) => x.id === p.id);

    if (item) {
      if (item.qty < p.stok) {
        item.qty++;
      } else {
        toast("Jumlah melebihi stok", true);
        return;
      }
    } else {
      c.push({
        id: p.id,
        nama: p.nama_produk,
        harga: Number(p.harga),
        stok: p.stok,
        qty: 1
      });
    }

    this.set(c);
  },

  count() {
    return this.get().reduce(
      (a, b) => a + b.qty,
      0
    );
  },

  clear() {
    localStorage.removeItem("ecaglow_cart");
  }
};

/* =====================================================
   LOGIN DAN SESI
===================================================== */

function setLoggedIn(user, profile) {
  currentUser = user
    ? {
        ...profile,
        id: user.id,
        email: user.email
      }
    : null;

  $("loginView").hidden = !!user;
  $("appView").hidden = !user;

  if (!user) return;

  $("userLabel").textContent =
    (currentUser.nama_lengkap || currentUser.email) +
    " (" + currentUser.role + ")";

  buildTabs();

  showView(
    currentUser.role === "admin"
      ? "dashboard"
      : "katalog"
  );
}

async function restoreSession() {
  const {
    data: { session },
    error
  } = await db.auth.getSession();

  if (error || !session) {
    setLoggedIn(null);
    return;
  }

  const { data: profile, error: profileError } =
    await db.from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .single();

  if (profileError || !profile) {
    await db.auth.signOut();
    setLoggedIn(null);
    return;
  }

  setLoggedIn(session.user, profile);
}

/* =====================================================
   TOMBOL PINDAH LOGIN / DAFTAR
===================================================== */

$("switchBtn").onclick = () => {
  registerMode = !registerMode;

  $("nameWrap").hidden = !registerMode;

  $("loginBtn").textContent =
    registerMode ? "Daftar" : "Masuk";

  $("switchBtn").textContent =
    registerMode
      ? "Sudah punya akun"
      : "Daftar akun";

  showMessage("loginMsg", "");
};

/* =====================================================
   FORM LOGIN DAN PENDAFTARAN
===================================================== */

$("loginForm").onsubmit = async (e) => {
  e.preventDefault();

  let email = $("loginEmail").value.trim();
  const password = $("loginPass").value;
  const nama = $("regName").value.trim();

  if (!email) {
    return showMessage(
      "loginMsg",
      "Email wajib diisi.",
      true
    );
  }

  if (!password) {
    return showMessage(
      "loginMsg",
      "Password wajib diisi.",
      true
    );
  }

  if (registerMode) {
    if (!nama) {
      return showMessage(
        "loginMsg",
        "Nama lengkap wajib diisi.",
        true
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return showMessage(
        "loginMsg",
        "Masukkan alamat email yang valid.",
        true
      );
    }

    if (password.length < 6) {
      return showMessage(
        "loginMsg",
        "Password minimal 6 karakter.",
        true
      );
    }
  } else {
    // Login admin menggunakan username
    if (!email.includes("@")) {
      email += "@ecaglow.com";
    }
  }

  const button = $("loginBtn");

  button.disabled = true;

  showMessage(
    "loginMsg",
    "Sedang memproses..."
  );

  try {
    let r;

    if (registerMode) {

      // PENDAFTARAN AKUN
      r = await db.auth.signUp({
        email,
        password,

        options: {
          data: {
            nama: nama
          },

          emailRedirectTo:
            window.location.origin
        }
      });

    } else {

      // LOGIN AKUN
      r = await db.auth.signInWithPassword({
        email,
        password
      });

    }

    if (r.error) {
      return showMessage(
        "loginMsg",
        r.error.message,
        true
      );
    }

    if (registerMode && !r.data.session) {
      return showMessage(
        "loginMsg",
        "Pendaftaran berhasil! Silakan cek email dan klik tautan konfirmasi untuk mengaktifkan akun."
      );
    }

    if (!r.data.session) {
      return showMessage(
        "loginMsg",
        "Sesi login belum tersedia.",
        true
      );
    }

    showMessage("loginMsg", "");

    await restoreSession();

  } catch (error) {
    showMessage(
      "loginMsg",
      "Terjadi kesalahan: " + error.message,
      true
    );

  } finally {
    button.disabled = false;
  }
};

/* =====================================================
   LOGOUT
===================================================== */

$("logoutBtn").onclick = async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    return toast(error.message, true);
  }

  cart.clear();
  setLoggedIn(null);
  toast("Berhasil keluar dari akun");
};

/* =====================================================
   NAVIGASI TAB
===================================================== */

const TABS = {
  pelanggan: [
    ["katalog", "Katalog"],
    ["keranjang", "Keranjang"],
    ["pesanan", "Pesanan saya"]
  ],

  admin: [
    ["dashboard", "Dashboard"],
    ["produk", "Produk"],
    ["adminpesanan", "Pesanan"]
  ]
};

const LOADERS = {
  katalog: loadCatalog,
  keranjang: renderCart,
  pesanan: loadMyOrders,
  dashboard: loadDashboard,
  produk: loadProducts,
  adminpesanan: loadAdminOrders
};

function buildTabs() {
  $("tabs").innerHTML =
    (TABS[currentUser.role] || [])
      .map(([k, label]) => `
        <button data-view="${k}" id="tab-${k}">
          ${label}
          ${k === "keranjang"
            ? `<span id="cartCount">${cart.count()}</span>`
            : ""}
        </button>
      `).join("");
}

function showView(name) {
  document.querySelectorAll(".view").forEach((v) => {
    v.hidden = v.id !== "v-" + name;
  });

  document.querySelectorAll("#tabs button").forEach((b) => {
    b.classList.toggle(
      "on",
      b.dataset.view === name
    );
  });

  if (LOADERS[name]) {
    LOADERS[name]();
  }
}

function updateCartCount() {
  const el = $("cartCount");

  if (el) {
    el.textContent = cart.count();
  }
}

/* =====================================================
   PELANGGAN: KATALOG
===================================================== */

async function loadCatalog() {
  const [
    { data: cats, error: catError },
    { data: prods, error }
  ] = await Promise.all([
    db.from("categories")
      .select("*")
      .order("nama_kategori"),

    db.from("products")
      .select("*, categories(nama_kategori)")
      .order("nama_produk")
  ]);

  if (error || catError) {
    return toast(
      (error || catError).message,
      true
    );
  }

  products = prods || [];

  const keep = $("catFilter").value;

  $("catFilter").innerHTML =
    '<option value="">Semua kategori</option>' +
    (cats || []).map((c) => `
      <option value="${c.id}">
        ${esc(c.nama_kategori)}
      </option>
    `).join("");

  $("catFilter").value = keep;

  renderCatalog();
}

function renderCatalog() {
  const q = $("search").value.toLowerCase();
  const k = $("catFilter").value;

  const list = products.filter((p) =>
    p.nama_produk.toLowerCase().includes(q) &&
    (!k || String(p.category_id) === k)
  );

  $("grid").innerHTML = list.length
    ? list.map((p) => `
      <div class="prod">
        <div class="img">
          ${p.gambar_url
            ? `<img
                src="${esc(p.gambar_url)}"
                alt="${esc(p.nama_produk)}"
                onerror="this.parentNode.textContent='🧴'">
              `
            : "🧴"}
        </div>

        <div class="t">
          <b>${esc(p.nama_produk)}</b>

          <small>
            ${esc(p.categories?.nama_kategori || "")}
            · stok ${p.stok}
          </small>

          <div class="price">
            ${rupiah(p.harga)}
          </div>

          <button
            class="btn"
            data-act="add"
            data-id="${p.id}"
            ${p.stok ? "" : "disabled"}>
            ${p.stok ? "Tambah" : "Stok habis"}
          </button>
        </div>
      </div>
    `).join("")
    : '<p class="muted">Produk tidak ditemukan.</p>';
}

$("search").oninput = renderCatalog;
$("catFilter").onchange = renderCatalog;

/* =====================================================
   PELANGGAN: KERANJANG
===================================================== */

function renderCart() {
  const c = cart.get();

  $("cartBox").innerHTML = c.length
    ? `
      <table>
        <tr>
          <th>Produk</th>
          <th>Qty</th>
          <th>Subtotal</th>
          <th>Aksi</th>
        </tr>

        ${c.map((i, x) => `
          <tr>
            <td>${esc(i.nama)}</td>

            <td>
              <input
                type="number"
                min="1"
                max="${i.stok}"
                value="${i.qty}"
                style="width:70px"
                data-qty="${x}">
            </td>

            <td>
              ${rupiah(i.harga * i.qty)}
            </td>

            <td>
              <button
                class="btn alt sm"
                data-act="remove"
                data-idx="${x}">
                Hapus
              </button>
            </td>
          </tr>
        `).join("")}
      </table>
    `
    : '<p class="muted">Keranjang kosong. Pilih produk di katalog.</p>';

  $("cartTotal").textContent = rupiah(
    c.reduce((a, i) => a + i.harga * i.qty, 0)
  );

  if (!$("address").value) {
    $("address").value = currentUser?.alamat || "";
  }

  updateCartCount();
}

/* =====================================================
   MEMBUAT PESANAN
===================================================== */

$("orderBtn").onclick = async () => {
  const c = cart.get();

  if (!c.length) {
    return toast("Keranjang kosong", true);
  }

  if (!$("address").value.trim()) {
    return toast("Isi alamat pengiriman", true);
  }

  $("orderBtn").disabled = true;

  try {
    const { error } = await db.rpc("buat_pesanan", {
      p_alamat: $("address").value.trim(),

      p_metode: $("payMethod").value,

      p_items: c.map((i) => ({
        product_id: i.id,
        qty: i.qty
      }))
    });

    if (error) {
      return toast(error.message, true);
    }

    cart.clear();

    toast(
      "Pesanan dibuat. Silakan upload bukti pembayaran."
    );

    showView("pesanan");

  } finally {
    $("orderBtn").disabled = false;
  }
};

/* =====================================================
   PELANGGAN: PESANAN SAYA
===================================================== */

async function loadMyOrders() {
  const { data, error } = await db
    .from("orders")
    .select(`
      *,
      order_items(
        qty,
        harga_satuan,
        products(nama_produk)
      ),
      payments(*)
    `)
    .order("created_at", {
      ascending: false
    });

  if (error) {
    return toast(error.message, true);
  }

  $("orderList").innerHTML = data.length
    ? data.map((o) => {
        const py = Array.isArray(o.payments)
          ? o.payments[0]
          : o.payments;

        const aksi =
          o.status === "menunggu_pembayaran"
            ? `
              <p class="muted">
                Pembayaran: ${esc(py?.metode || "-")}
                · ${esc(py?.status || "-")}
                ${py?.bukti_url
                  ? " · bukti sudah diunggah"
                  : ""}
              </p>

              <input
                type="file"
                accept="image/*"
                id="file-${o.id}"
                style="max-width:280px;margin-top:6px">

              <button
                class="btn sm"
                data-act="proof"
                data-id="${o.id}">
                Kirim bukti bayar
              </button>
            `
            : "";

        return `
          <div class="card">
            <b>Pesanan #${o.id}</b>

            <span class="tag ${
              o.status === "menunggu_pembayaran"
                ? "w"
                : o.status === "batal"
                ? "b"
                : ""
            }">
              ${STATUS[o.status] || o.status}
            </span>

            <p class="muted">
              ${new Date(o.created_at).toLocaleString("id-ID")}
              · ${esc(o.alamat_kirim)}
            </p>

            <table>
              ${o.order_items.map((i) => `
                <tr>
                  <td>${esc(i.products?.nama_produk)}</td>
                  <td>
                    ${i.qty} × ${rupiah(i.harga_satuan)}
                  </td>
                </tr>
              `).join("")}
            </table>

            <p>
              <b>Total ${rupiah(o.total_harga)}</b>
            </p>

            ${aksi}
          </div>
        `;
      }).join("")
    : '<p class="muted">Belum ada pesanan.</p>';
}

/* =====================================================
   UPLOAD BUKTI PEMBAYARAN
===================================================== */

async function sendProof(id) {
  const f = $("file-" + id)?.files[0];

  if (!f) {
    return toast("Pilih foto bukti bayar", true);
  }

  if (!f.type.startsWith("image/")) {
    return toast("File harus berupa gambar", true);
  }

  const ext = f.name.split(".").pop();

  const path =
    `${currentUser.id}/${id}-${Date.now()}.${ext}`;

  const up = await db.storage
    .from("bukti-bayar")
    .upload(path, f);

  if (up.error) {
    return toast(up.error.message, true);
  }

  const { error } = await db.rpc("kirim_bukti", {
    p_order_id: Number(id),
    p_path: path
  });

  if (error) {
    return toast(error.message, true);
  }

  toast("Bukti terkirim, menunggu verifikasi admin");

  loadMyOrders();
}

/* =====================================================
   ADMIN: DASHBOARD
===================================================== */

async function loadDashboard() {
  const [
    { data: o, error },
    { data: p, error: productError }
  ] = await Promise.all([
    db.from("orders")
      .select("*, profiles(nama_lengkap)")
      .order("created_at", { ascending: false }),

    db.from("products").select("stok")
  ]);

  if (error || productError) {
    return toast(
      (error || productError).message,
      true
    );
  }

  $("st1").textContent = rupiah(
    o.filter((x) =>
      !["menunggu_pembayaran", "batal"].includes(x.status)
    ).reduce(
      (a, x) => a + Number(x.total_harga),
      0
    )
  );

  $("st2").textContent = o.length;

  $("st3").textContent = o.filter(
    (x) => x.status === "menunggu_pembayaran"
  ).length;

  $("st4").textContent = p.filter(
    (x) => x.stok <= 5
  ).length;

  $("recentTable").innerHTML = `
    <tr>
      <th>No.</th>
      <th>Pelanggan</th>
      <th>Total</th>
      <th>Status</th>
    </tr>

    ${o.slice(0, 8).map((x) => `
      <tr>
        <td>#${x.id}</td>
        <td>${esc(x.profiles?.nama_lengkap || "-")}</td>
        <td>${rupiah(x.total_harga)}</td>
        <td>${STATUS[x.status] || x.status}</td>
      </tr>
    `).join("")}
  `;
}

/* =====================================================
   ADMIN: KELOLA PRODUK
===================================================== */

async function loadProducts() {
  const [
    { data: cats, error: catError },
    { data, error }
  ] = await Promise.all([
    db.from("categories")
      .select("*")
      .order("nama_kategori"),

    db.from("products")
      .select("*, categories(nama_kategori)")
      .order("id")
  ]);

  if (error || catError) {
    return toast(
      (error || catError).message,
      true
    );
  }

  products = data || [];

  $("pCat").innerHTML =
    '<option value="">Tanpa kategori</option>' +
    (cats || []).map((c) => `
      <option value="${c.id}">
        ${esc(c.nama_kategori)}
      </option>
    `).join("");

  $("productTable").innerHTML = `
    <tr>
      <th>Foto</th>
      <th>Nama</th>
      <th>Kategori</th>
      <th>Harga</th>
      <th>Stok</th>
      <th>Aksi</th>
    </tr>

    ${data.map((p) => `
      <tr>
        <td>
          ${p.gambar_url
            ? `<img
                src="${esc(p.gambar_url)}"
                alt=""
                width="40"
                height="40"
                style="object-fit:contain"
                onerror="this.replaceWith('🧴')">
              `
            : "🧴"}
        </td>

        <td>${esc(p.nama_produk)}</td>

        <td>${esc(p.categories?.nama_kategori || "-")}</td>

        <td>${rupiah(p.harga)}</td>

        <td>${p.stok}</td>

        <td>
          <button
            class="btn alt sm"
            data-act="edit"
            data-id="${p.id}">
            Ubah
          </button>

          <button
            class="btn alt sm"
            data-act="del"
            data-id="${p.id}">
            Hapus
          </button>
        </td>
      </tr>
    `).join("")}
  `;
}

/* =====================================================
   FORM PRODUK
===================================================== */

function resetProductForm() {
  $("productForm").reset();
  $("pId").value = "";
}

$("pReset").onclick = resetProductForm;

$("productForm").onsubmit = async (e) => {
  e.preventDefault();

  const row = {
    nama_produk: $("pName").value,
    category_id: $("pCat").value || null,
    harga: Number($("pPrice").value),
    stok: Number($("pStock").value),
    gambar_url: $("pImg").value || null,
    deskripsi: $("pDesc").value
  };

  const r = $("pId").value
    ? await db.from("products")
        .update(row)
        .eq("id", $("pId").value)
    : await db.from("products")
        .insert(row);

  if (r.error) {
    return toast(r.error.message, true);
  }

  toast("Produk berhasil disimpan");

  resetProductForm();
  loadProducts();
};

/* =====================================================
   ADMIN: PESANAN
===================================================== */

async function loadAdminOrders() {
  const { data, error } = await db
    .from("orders")
    .select(`
      *,
      profiles(nama_lengkap),
      order_items(
        qty,
        products(nama_produk)
      ),
      payments(*)
    `)
    .order("created_at", {
      ascending: false
    });

  if (error) {
    return toast(error.message, true);
  }

  $("adminOrderList").innerHTML = data.length
    ? data.map((o) => {
        const py = Array.isArray(o.payments)
          ? o.payments[0]
          : o.payments;

        const bukti = py?.bukti_url
          ? `
            <button
              class="btn alt sm"
              data-act="viewproof"
              data-path="${esc(py.bukti_url)}">
              Lihat bukti bayar
            </button>
          `
          : '<span class="muted">Belum ada bukti bayar</span>';

        const verif =
          py?.bukti_url &&
          py.status !== "valid" &&
          o.status === "menunggu_pembayaran"
            ? `
              <button class="btn sm"
                data-act="valid"
                data-id="${o.id}">
                Verifikasi
              </button>

              <button class="btn alt sm"
                data-act="reject"
                data-id="${o.id}">
                Tolak
              </button>
            `
            : "";

        const opsi = Object.keys(STATUS).map((s) => `
          <option value="${s}"
            ${s === o.status ? "selected" : ""}>
            ${STATUS[s]}
          </option>
        `).join("");

        return `
          <div class="card">
            <b>
              #${o.id} ·
              ${esc(o.profiles?.nama_lengkap || "-")}
            </b>

            · ${rupiah(o.total_harga)}

            <p class="muted">
              ${esc(o.alamat_kirim)}
              · ${esc(py?.metode || "")}
              · bayar: ${esc(py?.status || "-")}
            </p>

            <p class="muted">
              ${o.order_items.map((i) =>
                esc(i.products?.nama_produk) +
                " ×" + i.qty
              ).join(", ")}
            </p>

            <p>${bukti} ${verif}</p>

            <p style="max-width:240px">
              <select
                data-orderstatus="${o.id}"
                aria-label="Status pesanan">
                ${opsi}
              </select>
            </p>
          </div>
        `;
      }).join("")
    : '<p class="muted">Belum ada pesanan.</p>';
}

/* =====================================================
   AKSI TOMBOL
===================================================== */

const ACTIONS = {

  add(b) {
    const p = products.find(
      (x) => x.id === Number(b.dataset.id)
    );

    if (!p) return;

    cart.add(p);
    updateCartCount();
    toast("Produk masuk keranjang");
  },

  remove(b) {
    const c = cart.get();

    c.splice(Number(b.dataset.idx), 1);

    cart.set(c);
    renderCart();
  },

  proof(b) {
    sendProof(b.dataset.id);
  },

  edit(b) {
    const p = products.find(
      (x) => x.id === Number(b.dataset.id)
    );

    if (!p) return;

    $("pId").value = p.id;
    $("pName").value = p.nama_produk;
    $("pCat").value = p.category_id || "";
    $("pPrice").value = p.harga;
    $("pStock").value = p.stok;
    $("pImg").value = p.gambar_url || "";
    $("pDesc").value = p.deskripsi || "";

    scrollTo(0, 0);
  },

  async del(b) {
    if (!confirm("Hapus produk ini?")) return;

    const { error } = await db
      .from("products")
      .delete()
      .eq("id", b.dataset.id);

    if (error) {
      return toast(
        "Gagal hapus: " + error.message,
        true
      );
    }

    toast("Produk dihapus");
    loadProducts();
  },

  async viewproof(b) {
    const { data, error } = await db.storage
      .from("bukti-bayar")
      .createSignedUrl(b.dataset.path, 300);

    if (error) {
      return toast(error.message, true);
    }

    window.open(data.signedUrl, "_blank");
  },

  async valid(b) {
    const a = await db.from("payments")
      .update({ status: "valid" })
      .eq("order_id", b.dataset.id);

    if (a.error) {
      return toast(a.error.message, true);
    }

    const o = await db.from("orders")
      .update({ status: "dikemas" })
      .eq("id", b.dataset.id);

    if (o.error) {
      return toast(o.error.message, true);
    }

    toast("Pembayaran valid, pesanan dikemas");

    loadAdminOrders();
  },

  async reject(b) {
    const { error } = await db.from("payments")
      .update({
        status: "ditolak",
        bukti_url: null
      })
      .eq("order_id", b.dataset.id);

    if (error) {
      return toast(error.message, true);
    }

    toast("Bukti ditolak, pelanggan diminta kirim ulang");

    loadAdminOrders();
  }
};

/* =====================================================
   EVENT DELEGATION
===================================================== */

document.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-view]");

  if (tab) {
    return showView(tab.dataset.view);
  }

  const b = e.target.closest("[data-act]");

  if (b && ACTIONS[b.dataset.act]) {
    ACTIONS[b.dataset.act](b);
  }
});

/* =====================================================
   UPDATE QTY DAN STATUS PESANAN
===================================================== */

document.addEventListener("change", async (e) => {

  if (e.target.dataset.qty !== undefined) {
    const c = cart.get();
    const i = Number(e.target.dataset.qty);

    c[i].qty = Math.max(
      1,
      Math.min(
        c[i].stok,
        Number(e.target.value) || 1
      )
    );

    cart.set(c);
    renderCart();

  } else if (e.target.dataset.orderstatus) {

    const { error } = await db
      .from("orders")
      .update({
        status: e.target.value
      })
      .eq("id", e.target.dataset.orderstatus);

    if (error) {
      return toast(error.message, true);
    }

    toast("Status pesanan diperbarui");
  }
});

/* =====================================================
   MEMANTAU PERUBAHAN STATUS AUTENTIKASI
===================================================== */

db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    setLoggedIn(null);
  }
});

/* =====================================================
   MULAI APLIKASI
===================================================== */

restoreSession();
