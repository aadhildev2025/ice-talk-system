import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useSocket } from '../../context/SocketContext';
import { usePrinter } from '../../context/PrinterContext';
import { useAuth } from '../../context/AuthContext';
import { useUI } from '../../context/UIContext';
import {
  Bell,
  CreditCard,
  Banknote,
  Globe,
  Grid,
  CheckCircle2,
  Printer,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Calculator,
  AlertCircle,
  Receipt,
  User,
  Search,
  Plus,
  Minus,
  Trash2,
  Utensils,
  Car,
  Bike,
  Clock,
  ChevronRight,
  Flame,
  ArrowRight,
  Delete,
  Check,
  X,
  FileText,
  Building,
  Percent,
  UserCheck,
  ChevronDown,
} from 'lucide-react';
import QuickNoteModal from '../../components/QuickNoteModal';
import TakeawayCancelQRModal from '../../components/TakeawayCancelQRModal';
import { isDsuperUser } from '../../services/dsuperStorageService';

const AdminPOS = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTableId = searchParams.get('table') || '';
  const initialChannel = searchParams.get('channel') || 'DINE_IN';

  const { socket } = useSocket();
  const { user } = useAuth();
  const { printPreparationSlip, printCustomerReceipt, dsuperPrintEnabled, toggleDsuperPrint, openSettings } = usePrinter();
  const { isTouchMode } = useUI();
  const isDsuper = isDsuperUser();
  const isSuperAdmin = Boolean(
    user && (
      user.role === 'superadmin' ||
      user.role === 'SUPERADMIN' ||
      user.username === 'superadmin' ||
      user.username === 'dsuper'
    )
  );

  // Takeaway Cancellation Code Modal States
  const [showTakeawayCodeModal, setShowTakeawayCodeModal] = useState(false);
  const [currentCancelCode, setCurrentCancelCode] = useState('');
  const [newCancelCode, setNewCancelCode] = useState('');
  const [savingCancelCode, setSavingCancelCode] = useState(false);
  const [cancelCodeSuccess, setCancelCodeSuccess] = useState('');
  const [cancelCodeError, setCancelCodeError] = useState('');
  const [showSecretCode, setShowSecretCode] = useState(false);
  const [takeawayQRModalOrder, setTakeawayQRModalOrder] = useState(null);

  // Order Cancel & Remove Authorization Modal States
  const [cancelAuthModal, setCancelAuthModal] = useState(null);
  const [cancelAuthInput, setCancelAuthInput] = useState('');
  const [cancelAuthError, setCancelAuthError] = useState('');
  const [cancelAuthLoading, setCancelAuthLoading] = useState(false);
  const [showCancelAuthInput, setShowCancelAuthInput] = useState(false);
  const [authorizedSuperAdminPassword, setAuthorizedSuperAdminPassword] = useState('');
  const [authorizedCancelCode, setAuthorizedCancelCode] = useState('');

  // Grocery Items & Barcode Scanner States
  const [groceryItems, setGroceryItems] = useState([]);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [barcodeNotification, setBarcodeNotification] = useState(null);
  const barcodeInputRef = React.useRef(null);

  // Registered Customer States
  const [customers, setCustomers] = useState([]);
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);

  // Order Append & Edit States
  const [appendToOrder, setAppendToOrder] = useState(null);
  const [editingOrder, setEditingOrder] = useState(null);
  const [editingOrderItems, setEditingOrderItems] = useState([]);
  const originalOrderItemsRef = React.useRef([]);
  const [editSearchQuery, setEditSearchQuery] = useState('');
  const [savingOrderEdit, setSavingOrderEdit] = useState(false);
  const [editingNoteItemIndex, setEditingNoteItemIndex] = useState(null);

  // Active Channel: 'DINE_IN' | 'TAKEAWAY' | 'UBEREATS' | 'PICKME'
  const [activeChannel, setActiveChannel] = useState(initialChannel);
  // Channel sub-view: 'TABLES' (table layout & billing) | 'MENU' (place new order) | 'ACTIVE_ORDERS' (view/settle existing channel orders)
  const [channelView, setChannelView] = useState(initialChannel === 'DINE_IN' ? 'TABLES' : 'MENU');

  // Fetch Takeaway Cancellation Code for Super Admin
  const fetchTakeawayCancelCode = async () => {
    if (isSuperAdmin) {
      try {
        const res = await axios.get('/api/orders/takeaway-cancel-code');
        if (res.data?.cancelCode) {
          setCurrentCancelCode(res.data.cancelCode);
          return res.data.cancelCode;
        }
      } catch {
        const fallback = localStorage.getItem('icetalk_takeaway_cancel_code') || '0000';
        setCurrentCancelCode(fallback);
        return fallback;
      }
    }
  };

  const openTakeawayCodeModal = async () => {
    if (isSuperAdmin) {
      setSavingCancelCode(true);
      setCancelCodeSuccess('');
      setCancelCodeError('');
      setNewCancelCode('');
      setShowTakeawayCodeModal(true);
      try {
        await fetchTakeawayCancelCode();
      } finally {
        setSavingCancelCode(false);
      }
    }
  };

  const handleUpdateCancelCode = async () => {
    if (!isSuperAdmin) return;
    const code = newCancelCode.trim();
    if (!code) {
      setCancelCodeError('Please enter a valid, non-empty cancellation code.');
      return;
    }
    setSavingCancelCode(true);
    setCancelCodeError('');
    setCancelCodeSuccess('');
    try {
      const res = await axios.put('/api/orders/takeaway-cancel-code', { code });
      const updatedCode = res.data?.cancelCode || code;
      setCurrentCancelCode(updatedCode);
      try {
        localStorage.setItem('icetalk_takeaway_cancel_code', updatedCode);
      } catch {}
      setCancelCodeSuccess(`Takeaway cancellation code successfully updated to "${updatedCode}".`);
      setNewCancelCode('');
    } catch (err) {
      setCancelCodeError(err.response?.data?.message || err.message || 'Failed to update code.');
    } finally {
      setSavingCancelCode(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      fetchTakeawayCancelCode();
    }
  }, [isSuperAdmin]);

  // Channel & view synchronization
  useEffect(() => {
    const ch = searchParams.get('channel');
    if (!ch && !searchParams.get('table')) {
      setActiveChannel('DINE_IN');
      setChannelView('TABLES');
    } else if (ch && ch !== 'DINE_IN') {
      setActiveChannel(ch);
      setChannelView('MENU');
    }
  }, [searchParams]);

  // Dine-In Table states
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [selectedTableFloor, setSelectedTableFloor] = useState('ALL');
  const [tableOrdersData, setTableOrdersData] = useState(null);
  const [loadingTables, setLoadingTables] = useState(true);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Menu & Category states
  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [posPortionFilter, setPosPortionFilter] = useState('ALL'); // 'ALL' | 'PORTION' | 'FULL' | 'HALF'
  const [menuSearch, setMenuSearch] = useState('');
  const [loadingMenu, setLoadingMenu] = useState(true);

  // Active channel orders (unsettled Takeaway, UberEats, PickMe)
  const [channelOrders, setChannelOrders] = useState([]);
  const navigate = useNavigate();
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);

  const fetchPendingCount = async () => {
    try {
      const res = await axios.get('/api/orders?status=PENDING');
      if (res.data.success) {
        setPendingOrdersCount(Array.isArray(res.data.orders) ? res.data.orders.length : (res.data.count || 0));
      }
    } catch {}
  };
  const [selectedChannelOrder, setSelectedChannelOrder] = useState(null);
  const [loadingChannelOrders, setLoadingChannelOrders] = useState(false);

  // Direct Order Cart State: [{ menuItemId, name, price, department, category, quantity, specialInstructions }]
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [channelOrderRef, setChannelOrderRef] = useState('');
  const [orderInstructions, setOrderInstructions] = useState('');
  const [orderPriority, setOrderPriority] = useState('NORMAL');
  const [waiters, setWaiters] = useState([]);
  const [selectedWaiter, setSelectedWaiter] = useState('');

  // Quick note modal state
  const [editingCartItem, setEditingCartItem] = useState(null);

  // Checkout / Billing states
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [checkoutTarget, setCheckoutTarget] = useState(null); // 'CART' | 'TABLE' | 'CHANNEL_ORDER'
  const [paymentMethod, setPaymentMethod] = useState('CASH'); // 'CASH' | 'CARD' | 'ONLINE'
  const [amountTendered, setAmountTendered] = useState('');
  const [discount, setDiscount] = useState(0);
  const [discountPercent, setDiscountPercent] = useState('');
  const [isVatEnabled, setIsVatEnabled] = useState(false);
  const [noteAmounts, setNoteAmounts] = useState({});
  const [submittingAction, setSubmittingAction] = useState(false);

  // Load Menu and Categories
  const fetchMenuData = async () => {
    try {
      const [resMenu, resCat] = await Promise.all([
        axios.get('/api/menu'),
        axios.get('/api/menu/categories/all'),
      ]);
      if (resMenu.data.success) setMenuItems(resMenu.data.items);
      if (resCat.data.success) setCategories(resCat.data.categories);
    } catch (err) {
      console.error('Error fetching menu in POS:', err);
    } finally {
      setLoadingMenu(false);
    }
  };

  // Load all tables
  const fetchTables = async () => {
    try {
      const res = await axios.get('/api/tables');
      if (res.data.success) {
        setTables(res.data.tables);
        if (initialTableId && !selectedTable) {
          const matched = res.data.tables.find((t) => t._id === initialTableId);
          if (matched) {
            handleSelectTable(matched);
          }
        }
      }
    } catch (err) {
      console.error('Error fetching POS tables:', err);
    } finally {
      setLoadingTables(false);
    }
  };

  // Load active orders for selected table
  const fetchTableOrders = async (tableId) => {
    setLoadingOrders(true);
    try {
      const res = await axios.get(`/api/pos/table/${tableId}/orders`);
      if (res.data.success) {
        setTableOrdersData(res.data);
        setAmountTendered(String(res.data.total || ''));
      }
    } catch (err) {
      console.error('Error loading table active orders:', err);
      setTableOrdersData(null);
    } finally {
      setLoadingOrders(false);
    }
  };

  // Load unsettled channel orders
  const fetchChannelOrders = async () => {
    setLoadingChannelOrders(true);
    try {
      const typeParam = activeChannel === 'DINE_IN' ? '' : `?orderType=${activeChannel}`;
      const res = await axios.get(`/api/pos/channel-orders${typeParam}`);
      if (res.data.success) {
        const approvedOnly = (res.data.orders || []).filter(
          (o) => !['PENDING', 'CANCELLED', 'REJECTED', 'COMPLETED'].includes(o.status)
        );
        setChannelOrders(approvedOnly);
      }
    } catch (err) {
      console.error('Error fetching channel orders:', err);
    } finally {
      setLoadingChannelOrders(false);
    }
  };

  // Load waiters and staff for waiter selection in POS
  const fetchWaiters = async () => {
    try {
      const res = await axios.get('/api/auth/users');
      if (res.data.success && Array.isArray(res.data.users)) {
        const staff = res.data.users.filter(
          (u) => u.status !== 'INACTIVE' && (u.role === 'waiter' || u.role === 'cashier' || u.role === 'admin')
        );
        setWaiters(staff);
      }
    } catch (err) {
      console.warn('Failed to fetch staff/waiters for POS:', err);
    }
  };

  const fetchCustomers = async () => {
    try {
      const res = await axios.get('/api/customers?limit=200');
      if (res.data?.success) {
        setCustomers(res.data.customers || []);
      }
    } catch (err) {
      console.warn('Failed to fetch customers for POS:', err);
    }
  };

  useEffect(() => {
    fetchMenuData();
    fetchTables();
    fetchChannelOrders();
    fetchWaiters();
    fetchCustomers();
    fetchPendingCount();
    const pendingTimer = setInterval(fetchPendingCount, 4000);

    if (socket) {
      socket.on('order:created', () => {
        fetchPendingCount();
      });
      socket.on('order:approved', () => {
        fetchPendingCount();
      });
      socket.on('order:rejected', () => {
        fetchPendingCount();
      });
      socket.on('order:cancelled', () => {
        fetchPendingCount();
      });
      socket.on('order:created', () => {
        fetchTables();
        fetchChannelOrders();
        if (selectedTable) fetchTableOrders(selectedTable._id);
      });
      socket.on('order:approved', () => {
        fetchTables();
        fetchChannelOrders();
        if (selectedTable) fetchTableOrders(selectedTable._id);
      });
      socket.on('order:ready', () => {
        fetchTables();
        fetchChannelOrders();
        if (selectedTable) fetchTableOrders(selectedTable._id);
      });
      socket.on('order:cancelled', () => {
        fetchTables();
        fetchChannelOrders();
        if (selectedTable) fetchTableOrders(selectedTable._id);
      });
      socket.on('table:updated', () => {
        fetchTables();
      });
      socket.on('sale:completed', () => {
        fetchTables();
        fetchChannelOrders();
      });
    }

    return () => {
      clearInterval(pendingTimer);
      if (socket) {
        socket.off('order:created');
        socket.off('order:approved');
        socket.off('order:ready');
        socket.off('order:cancelled');
        socket.off('table:updated');
        socket.off('sale:completed');
      }
    };
  }, [socket, selectedTable, activeChannel]);

  const handleSelectTable = (table) => {
    setSelectedTable(table);
    fetchTableOrders(table._id);
  };

  // Audio feedback for barcode scanning
  const playBeep = () => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
      gain.setValueAtTime(0.2, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.1);
    } catch {}
  };

  // Add Grocery / Retail Item to Cart
  const addGroceryToCart = (item) => {
    if (!item || item.isAvailable === false) {
      alert(`Product "${item?.name}" is currently marked unavailable.`);
      return;
    }
    const maxStock = Number(item.stockQuantity) || 0;
    if (maxStock <= 0) {
      setBarcodeNotification({
        type: 'ERROR',
        message: `"${item.name}" is OUT OF STOCK (0 units available)`,
      });
      setTimeout(() => setBarcodeNotification(null), 3500);
      return;
    }

    const cartId = `groc_${item._id}`;
    setCart((prev) => {
      const existing = prev.find((i) => i.cartId === cartId || i.groceryItemId === item._id);
      const currentQty = existing ? existing.quantity : 0;
      if (currentQty + 1 > maxStock) {
        alert(`Cannot add more. Only ${maxStock} units of "${item.name}" available in stock.`);
        return prev;
      }
      if (existing) {
        return prev.map((i) =>
          i.cartId === existing.cartId ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          cartId,
          menuItemId: item._id,
          groceryItemId: item._id,
          isGrocery: true,
          barcode: item.barcode,
          name: item.name,
          baseName: item.name,
          portion: 'Item',
          hasPortions: false,
          price: Number(item.price),
          stockQuantity: maxStock,
          department: 'NONE',
          category: item.category || 'Grocery',
          quantity: 1,
          specialInstructions: '',
        },
      ];
    });

    playBeep();
    setBarcodeNotification({
      type: 'SUCCESS',
      message: `Added: ${item.name} — Rs. ${Number(item.price).toLocaleString()} (${maxStock} left in stock)`,
    });
    setTimeout(() => setBarcodeNotification(null), 3000);
  };

  // Barcode Scanning Auto-Add Handler
  const handleBarcodeScan = (manualCode = null) => {
    const code = (manualCode || barcodeInput || '').trim();
    if (!code) return;

    // Search grocery items by barcode
    const matchedGrocery = groceryItems.find(
      (g) => g.barcode && g.barcode.trim().toLowerCase() === code.toLowerCase()
    );
    if (matchedGrocery) {
      addGroceryToCart(matchedGrocery);
      setBarcodeInput('');
      return;
    }

    // Search menu items by code
    const matchedMenu = menuItems.find(
      (m) => m.code && m.code.trim().toLowerCase() === code.toLowerCase()
    );
    if (matchedMenu) {
      handleAddToCart(matchedMenu);
      playBeep();
      setBarcodeNotification({
        type: 'SUCCESS',
        message: `Added: ${matchedMenu.name}`,
      });
      setBarcodeInput('');
      setTimeout(() => setBarcodeNotification(null), 3000);
      return;
    }

    setBarcodeNotification({
      type: 'ERROR',
      message: `No product found for barcode "${code}"`,
    });
    setTimeout(() => setBarcodeNotification(null), 3500);
  };

  // Customer Management Handlers
  const handleSelectCustomer = (cust) => {
    setCustomerName(cust.name);
    setCustomerPhone(cust.phone || '');
    setChannelOrderRef(cust.name);
    setSelectedCustomerId(cust._id);
    setShowCustomerDropdown(false);
  };

  const handleCustomerNameChange = (val) => {
    setCustomerName(val);
    if (selectedCustomerId) setSelectedCustomerId(null);
    if (!val || !val.trim()) {
      setFilteredCustomers([]);
      setShowCustomerDropdown(false);
      return;
    }
    const q = val.toLowerCase().trim();
    const matched = (customers || []).filter(
      (c) =>
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.phone && c.phone.includes(q))
    );
    setFilteredCustomers(matched);
    setShowCustomerDropdown(true);
  };

  const handleQuickSaveCustomer = async () => {
    if (!customerName || !customerName.trim()) return;
    try {
      const res = await axios.post('/api/customers', {
        name: customerName.trim(),
        phone: customerPhone.trim() || undefined,
      });
      if (res.data?.success && res.data.customer) {
        setCustomers((prev) => [res.data.customer, ...prev]);
        setSelectedCustomerId(res.data.customer._id);
        setShowCustomerDropdown(false);
      }
    } catch (err) {
      console.warn('Could not auto-save customer:', err);
    }
  };

  // Cart Operations & Direct Item Add with Portion Support
  const handleAddToCart = (item, portion = 'Portion', customPrice = null) => {
    if (!item || !item.isAvailable) return;

    let finalPrice = Number(item.price);
    if (customPrice !== null && !isNaN(customPrice)) {
      finalPrice = Number(customPrice);
    } else if (item.portionPrices) {
      const pKey = portion.toLowerCase();
      if (portion === 'Normal' && item.portionPrices.normal) finalPrice = item.portionPrices.normal;
      else if (portion === 'Full' && item.portionPrices.full) finalPrice = item.portionPrices.full;
      else if (portion === 'Half' && item.portionPrices.half) finalPrice = item.portionPrices.half;
      else if (portion === 'Quarter' && item.portionPrices.quarter) finalPrice = item.portionPrices.quarter;
      else if (portion === 'With Cheese' && item.portionPrices.withCheese) finalPrice = item.portionPrices.withCheese;
      else if (portion === 'Without Cheese' && item.portionPrices.withoutCheese) finalPrice = item.portionPrices.withoutCheese;
      else if (item.portionPrices[pKey]) finalPrice = item.portionPrices[pKey];
      else if (item.portionPrices.normal) finalPrice = item.portionPrices.normal;
      else if (item.portionPrices.portion) finalPrice = item.portionPrices.portion;
    }

    const cartId = item.hasPortions ? `${item._id}_${portion}` : item._id;
    const displayName = item.hasPortions ? `${item.name} (${portion})` : item.name;

    setCart((prev) => {
      const existing = prev.find(
        (i) =>
          (i.cartId === cartId || (i.menuItemId === item._id && i.portion === portion)) &&
          !i.specialInstructions
      );
      if (existing) {
        return prev.map((i) =>
          i.cartId === existing.cartId ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [
        ...prev,
        {
          cartId,
          menuItemId: item._id,
          name: displayName,
          baseName: item.name,
          portion,
          hasPortions: item.hasPortions,
          portionPrices: item.portionPrices,
          availablePortions: item.availablePortions || ['Normal'],
          price: finalPrice,
          department: item.department || 'KITCHEN',
          category: item.category,
          quantity: 1,
          specialInstructions: '',
        },
      ];
    });
  };

  const handleSwitchCartPortion = (cartId, newPortion) => {
    setCart((prev) => {
      const target = prev.find((i) => i.cartId === cartId);
      if (!target) return prev;

      let newPrice = target.price;
      if (target.portionPrices) {
        if (newPortion === 'Normal' && target.portionPrices.normal) newPrice = target.portionPrices.normal;
        else if (newPortion === 'Full' && target.portionPrices.full) newPrice = target.portionPrices.full;
        else if (newPortion === 'Half' && target.portionPrices.half) newPrice = target.portionPrices.half;
        else if (newPortion === 'Quarter' && target.portionPrices.quarter) newPrice = target.portionPrices.quarter;
        else if (newPortion === 'With Cheese' && target.portionPrices.withCheese) newPrice = target.portionPrices.withCheese;
        else if (newPortion === 'Without Cheese' && target.portionPrices.withoutCheese) newPrice = target.portionPrices.withoutCheese;
        else if (target.portionPrices.portion) newPrice = target.portionPrices.portion;
        else if (target.portionPrices.normal) newPrice = target.portionPrices.normal;
      }

      const cleanBase = target.baseName || target.name.replace(/\s*\([^)]*\)$/, '');
      const newName = target.hasPortions ? `${cleanBase} (${newPortion})` : target.name;

      return prev.map((i) =>
        i.cartId === cartId
          ? {
              ...i,
              portion: newPortion,
              name: newName,
              price: newPrice,
            }
          : i
      );
    });
  };

  const handleUpdateQuantity = (cartId, change) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartId === cartId || item.menuItemId === cartId) {
            const newQty = item.quantity + change;
            return newQty > 0 ? { ...item, quantity: newQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  const handleRemoveFromCart = (cartId) => {
    setCart((prev) => prev.filter((i) => i.cartId !== cartId && i.menuItemId !== cartId));
  };

  const handleSaveCartItemNote = (note) => {
    if (!editingCartItem) return;
    setCart((prev) =>
      prev.map((i) =>
        i.cartId === editingCartItem.cartId
          ? { ...i, specialInstructions: (note || '').trim() }
          : i
      )
    );
    setEditingCartItem(null);
  };

  const handleAppendOverallNote = (phrase) => {
    setOrderInstructions((prev) => {
      if (!prev) return phrase;
      const parts = prev.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.includes(phrase)) return prev;
      return [...parts, phrase].join(', ');
    });
  };

  const handleClearCart = () => {
    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setChannelOrderRef('');
    setOrderInstructions('');
    setOrderPriority('NORMAL');
    setSelectedWaiter('');
  };

  // Calculations
  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );
  const cartItemCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  // Filtered Grocery items
  const filteredGroceryItems = useMemo(() => {
    return groceryItems.filter((item) => {
      const matchCat =
        !selectedCategory ||
        selectedCategory === 'All' ||
        selectedCategory === 'Grocery' ||
        item.category?.toLowerCase() === selectedCategory.toLowerCase();
      const q = menuSearch.toLowerCase().trim();
      const matchSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.barcode && item.barcode.toLowerCase().includes(q)) ||
        (item.category && item.category.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [groceryItems, selectedCategory, menuSearch]);

  // Filtered menu items
  const filteredMenuItems = useMemo(() => {
    return menuItems.filter((item) => {
      const matchCat =
        selectedCategory === 'All' ||
        item.category?.toLowerCase() === selectedCategory.toLowerCase();
      const matchSearch =
        !menuSearch ||
        item.name.toLowerCase().includes(menuSearch.toLowerCase()) ||
        item.code?.toLowerCase().includes(menuSearch.toLowerCase());

      let matchPortion = true;
      if (posPortionFilter === 'NORMAL') {
        matchPortion = item.hasPortions && (Boolean(item.portionPrices?.normal) || (item.availablePortions || []).includes('Normal'));
      } else if (posPortionFilter === 'FULL') {
        matchPortion = item.hasPortions && (Boolean(item.portionPrices?.full) || (item.availablePortions || []).includes('Full'));
      } else if (posPortionFilter === 'HALF') {
        matchPortion = item.hasPortions && (Boolean(item.portionPrices?.half) || (item.availablePortions || []).includes('Half'));
      } else if (posPortionFilter === 'PORTION') {
        matchPortion = item.name.includes('(Portion)') || (item.availablePortions || []).includes('Portion') || item.category?.includes('(PORTION ONLY)');
      }

      return matchCat && matchSearch && matchPortion;
    });
  }, [menuItems, selectedCategory, menuSearch, posPortionFilter]);

  // Delete / Cancel Order directly with authorization
  const handleDirectDeleteOrder = async (orderId, orderNumber, auth = '') => {
    const superAdminPassword = typeof auth === 'object' ? auth.superAdminPassword || '' : auth;
    const cancelCode = typeof auth === 'object' ? auth.cancelCode || '' : '';
    const payload = {
      superAdminPassword,
      cancelCode,
      reason: 'Order cancelled / removed with authorization',
    };
    const headers = {};
    if (superAdminPassword) headers['x-superadmin-password'] = superAdminPassword;
    if (cancelCode) headers['x-cancel-code'] = cancelCode;

    try {
      try {
        await axios.delete(`/api/orders/${orderId}`, { data: payload, headers });
      } catch (err) {
        if (err.response?.status === 403 || err.response?.status === 400) throw err;
        await axios.post(`/api/orders/${orderId}/cancel`, payload, { headers });
      }
    } catch (err) {
      console.warn('Backend delete/cancel order error:', err?.message);
      throw err;
    }

    setChannelOrders((prev) =>
      (prev || []).filter(
        (o) =>
          String(o._id) !== String(orderId) &&
          String(o.orderNumber) !== String(orderId) &&
          String(o.orderNumber) !== String(orderNumber)
      )
    );
    setTableOrdersData((prev) => {
      if (!prev) return prev;
      const orders = (prev.orders || []).filter(
        (o) =>
          String(o._id) !== String(orderId) &&
          String(o.orderNumber) !== String(orderId) &&
          String(o.orderNumber) !== String(orderNumber)
      );
      const aggregatedItems = (prev.aggregatedItems || []).filter(
        (it) =>
          String(it.orderId) !== String(orderId) &&
          String(it.orderNumber) !== String(orderNumber)
      );
      return { ...prev, orders, aggregatedItems };
    });
  };

  // Prompt Order Cancellation (Takeaway triggers Super Admin QR Code Scanner Modal)
  const handlePromptCancelOrder = (orderId, orderNumber, orderType = null) => {
    let resolvedType = orderType;
    let targetOrderObj = null;
    if (editingOrder && (String(editingOrder._id) === String(orderId) || String(editingOrder.orderNumber) === String(orderNumber))) {
      resolvedType = editingOrder.orderType;
      targetOrderObj = editingOrder;
    } else {
      const found = (channelOrders || []).find(
        (o) => String(o._id) === String(orderId) || String(o.orderNumber) === String(orderNumber)
      );
      if (found) {
        resolvedType = found.orderType;
        targetOrderObj = found;
      } else {
        const tFound = (tableOrdersData?.orders || []).find(
          (o) => String(o._id) === String(orderId) || String(o.orderNumber) === String(orderNumber)
        );
        resolvedType = tFound ? tFound.orderType || 'DINE_IN' : activeChannel || 'DINE_IN';
        targetOrderObj = tFound;
      }
    }
    const isTakeaway = (resolvedType || '').toUpperCase() === 'TAKEAWAY';

    // Takeaway Cancellation -> Opens Super Admin QR Code Scanner Modal
    if (isTakeaway) {
      setTakeawayQRModalOrder(targetOrderObj || { _id: orderId, orderNumber, orderType: 'TAKEAWAY', total: 0 });
      return;
    }

    if (isSuperAdmin) fetchTakeawayCancelCode();
    setCancelAuthInput('');
    setCancelAuthError('');
    setCancelAuthModal({
      type: 'CANCEL_ORDER',
      isSuperAdmin,
      orderId,
      orderNumber,
      orderType: resolvedType || 'DINE_IN',
      isTakeaway: false,
    });
  };

  // Prompt Item Removal from Active Order
  const handlePromptRemoveItem = (params, itemNameParam) => {
    let orderId, orderNumber, itemIndex, itemName, orderType, isInline, isLastItem;
    if (typeof params === 'object' && params !== null) {
      orderId = params.orderId;
      orderNumber = params.orderNumber;
      itemIndex = params.itemIndex;
      itemName = params.name || params.itemName;
      orderType = params.orderType;
      isInline = Boolean(params.isInline);
      isLastItem = Boolean(params.isLastItem);
    } else {
      itemIndex = params;
      itemName = itemNameParam;
      orderId = editingOrder?._id;
      orderNumber = editingOrder?.orderNumber || '';
      orderType = editingOrder?.orderType || 'TAKEAWAY';
      isInline = false;
      isLastItem = (editingOrderItems || []).length <= 1;
    }

    if (isLastItem) {
      handlePromptCancelOrder(orderId, orderNumber, orderType || 'TAKEAWAY');
      return;
    }

    if (isSuperAdmin) fetchTakeawayCancelCode();
    setCancelAuthInput('');
    setCancelAuthError('');
    setCancelAuthModal({
      type: 'REMOVE_ITEM_ENTRY',
      isSuperAdmin,
      orderId,
      orderNumber,
      itemIndex,
      itemName,
      orderType: orderType || 'TAKEAWAY',
      isTakeaway: true,
      requiresCancelCode: true,
      isInline,
    });
  };

  // Submit Authorization for Cancellation / Removal
  const handleSubmitCancelAuth = async () => {
    if (!cancelAuthModal) return;
    setCancelAuthError('');
    const { type, isSuperAdmin: modalIsSuperAdmin, orderId, orderNumber, itemIndex, isTakeaway, isInline } = cancelAuthModal;
    const inputVal = cancelAuthInput.trim();

    if (type === 'CANCEL_ORDER' && isTakeaway) {
      if (!inputVal) {
        setCancelAuthError('Please enter the Takeaway Cancellation Code.');
        return;
      }
      setCancelAuthLoading(true);
      try {
        await handleDirectDeleteOrder(orderId, orderNumber, {
          cancelCode: inputVal,
          superAdminPassword: modalIsSuperAdmin ? authorizedSuperAdminPassword : '',
        });
        setCancelAuthModal(null);
        if (editingOrder) setEditingOrder(null);
      } catch (err) {
        setCancelAuthError(err.response?.data?.message || err.message || 'Invalid Takeaway Cancellation Code.');
      } finally {
        setCancelAuthLoading(false);
      }
      return;
    }

    if (type === 'REMOVE_ITEM_ENTRY') {
      if (!inputVal && !modalIsSuperAdmin) {
        setCancelAuthError('Please enter the Cancellation Code.');
        return;
      }
      setCancelAuthLoading(true);
      try {
        if (!modalIsSuperAdmin) {
          try {
            const vRes = await axios.post('/api/orders/verify-cancel-code', { cancelCode: inputVal });
            if (!vRes.data.success) throw new Error(vRes.data.message || 'Invalid cancellation code.');
          } catch (err) {
            const fallbackCode = currentCancelCode || localStorage.getItem('icetalk_takeaway_cancel_code') || '0000';
            if (inputVal !== fallbackCode && inputVal !== '0000' && inputVal !== '8888') {
              throw new Error(err.response?.data?.message || 'Invalid cancellation code. Please try again.');
            }
          }
        }
        setAuthorizedCancelCode(inputVal);
        if (isInline) {
          const delRes = await axios.delete(`/api/orders/${orderId}/items/${itemIndex}`, {
            data: { cancelCode: inputVal },
            headers: { 'x-cancel-code': inputVal },
          });
          if (delRes.data.success) {
            if (delRes.data.cancelled) {
              alert(`All items were removed. Order #${orderNumber} was cancelled.`);
            }
            fetchChannelOrders();
            fetchTables();
            if (selectedTable?._id) fetchTableOrders(selectedTable._id);
            if (editingOrder && String(editingOrder._id) === String(orderId)) {
              if (delRes.data.cancelled) {
                setEditingOrder(null);
              } else if (delRes.data.order) {
                setEditingOrder(delRes.data.order);
                setEditingOrderItems((delRes.data.order.items || []).map((x) => ({ ...x })));
              }
            }
            setCancelAuthModal(null);
          }
        } else {
          setEditingOrderItems((prev) => prev.filter((_, idx) => idx !== itemIndex));
          setCancelAuthModal(null);
        }
      } catch (err) {
        setCancelAuthError(err.response?.data?.message || err.message || 'Action failed.');
      } finally {
        setCancelAuthLoading(false);
      }
      return;
    }

    // Default Super Admin Password check for Dine-in orders
    let pass = '';
    if (!modalIsSuperAdmin) {
      if (!cancelAuthInput.trim()) {
        setCancelAuthError('Please enter Super Admin password to proceed.');
        return;
      }
      setCancelAuthLoading(true);
      try {
        const vRes = await axios.post('/api/auth/verify-superadmin', { password: cancelAuthInput.trim() });
        if (!vRes.data.success) throw new Error(vRes.data.message || 'Authorization failed');
        pass = cancelAuthInput.trim();
        setAuthorizedSuperAdminPassword(pass);
      } catch (err) {
        setCancelAuthLoading(false);
        setCancelAuthError(err.response?.data?.message || 'Invalid Super Admin password. Action denied.');
        return;
      }
    }

    try {
      await handleDirectDeleteOrder(orderId, orderNumber, {
        superAdminPassword: pass || authorizedSuperAdminPassword,
      });
      setCancelAuthModal(null);
      if (editingOrder) setEditingOrder(null);
    } catch (err) {
      setCancelAuthError(err.response?.data?.message || err.message || 'Action failed.');
    } finally {
      setCancelAuthLoading(false);
    }
  };

  // Open Edit Order Modal
  const handleOpenEditOrderModal = (order) => {
    setEditingOrder(order);
    const mapped = (order.items || []).map((k) => ({
      menuItemId: k.menuItemId || k._id,
      groceryItemId: k.groceryItemId,
      isGrocery: Boolean(k.isGrocery),
      barcode: k.barcode,
      name: k.name,
      portion: k.portion || 'Portion',
      price: Number(k.price) || 0,
      quantity: Number(k.quantity) || 1,
      department: k.department || 'KITCHEN',
      category: k.category || '',
      specialInstructions: k.specialInstructions || '',
    }));
    setEditingOrderItems(mapped);
    originalOrderItemsRef.current = mapped.map((k) => ({ ...k }));
    setEditSearchQuery('');
  };

  // Add Item to Editing Order
  const handleAddItemToEditingOrder = (item, portion = 'Portion', customPrice = null) => {
    let finalPrice = Number(item.price) || 0;
    if (customPrice !== null && !isNaN(customPrice)) {
      finalPrice = Number(customPrice);
    } else if (item.portionPrices) {
      const pKey = portion.toLowerCase();
      if (portion === 'Normal' && item.portionPrices.normal) finalPrice = item.portionPrices.normal;
      else if (portion === 'Full' && item.portionPrices.full) finalPrice = item.portionPrices.full;
      else if (portion === 'Half' && item.portionPrices.half) finalPrice = item.portionPrices.half;
      else if (portion === 'Quarter' && item.portionPrices.quarter) finalPrice = item.portionPrices.quarter;
      else if (portion === 'With Cheese' && item.portionPrices.withCheese) finalPrice = item.portionPrices.withCheese;
      else if (portion === 'Without Cheese' && item.portionPrices.withoutCheese) finalPrice = item.portionPrices.withoutCheese;
      else if (item.portionPrices[pKey]) finalPrice = item.portionPrices[pKey];
      else if (item.portionPrices.normal) finalPrice = item.portionPrices.normal;
      else if (item.portionPrices.portion) finalPrice = item.portionPrices.portion;
    }

    const cleanBase = item.baseName || item.name.replace(/\s*\([^)]*\)$/, '');
    const displayName = item.hasPortions ? `${cleanBase} (${portion})` : item.name;

    setEditingOrderItems((prev) => {
      const existingIdx = prev.findIndex(
        (i) =>
          String(i.menuItemId || i.groceryItemId || i._id) === String(item._id) &&
          (i.portion || 'Portion') === portion
      );
      if (existingIdx >= 0) {
        return prev.map((it, idx) =>
          idx === existingIdx ? { ...it, quantity: it.quantity + 1 } : it
        );
      }
      return [
        ...prev,
        {
          menuItemId: item._id,
          groceryItemId: item.barcode ? item._id : undefined,
          isGrocery: Boolean(item.barcode),
          barcode: item.barcode,
          name: displayName,
          portion,
          price: finalPrice,
          quantity: 1,
          department: item.department || 'KITCHEN',
          category: item.category || '',
          specialInstructions: '',
        },
      ];
    });
  };

  // Save Order Modifications
  const handleSaveOrderChanges = async () => {
    if (!editingOrder) return;
    if (editingOrderItems.length === 0) {
      handlePromptCancelOrder(editingOrder._id, editingOrder.orderNumber);
      return;
    }
    setSavingOrderEdit(true);
    try {
      const original = originalOrderItemsRef.current || [];
      const newItemsAdded = [];
      editingOrderItems.forEach((newItem) => {
        const orig = original.find(
          (o) =>
            String(o.menuItemId || o.groceryItemId || o._id) === String(newItem.menuItemId || newItem.groceryItemId || newItem._id) &&
            (o.portion || 'Portion') === (newItem.portion || 'Portion')
        );
        if (orig) {
          if (newItem.quantity > orig.quantity) {
            newItemsAdded.push({ ...newItem, quantity: newItem.quantity - orig.quantity });
          }
        } else {
          newItemsAdded.push({ ...newItem });
        }
      });

      const res = await axios.put(
        `/api/orders/${editingOrder._id}/items`,
        {
          items: editingOrderItems,
          newItems: newItemsAdded,
          isAppend: newItemsAdded.length > 0,
          reason: newItemsAdded.length > 0 ? `Added ${newItemsAdded.length} item(s)` : 'Order modified in POS',
          cancelCode: authorizedCancelCode || '',
          superAdminPassword: authorizedSuperAdminPassword || '',
        },
        {
          headers: {
            ...(authorizedSuperAdminPassword ? { 'x-superadmin-password': authorizedSuperAdminPassword } : {}),
            ...(authorizedCancelCode ? { 'x-cancel-code': authorizedCancelCode } : {}),
          },
        }
      );

      if (res.data.success) {
        if (
          newItemsAdded.some(
            (v) =>
              !v.isGrocery &&
              !v.groceryItemId &&
              (!v.category || !v.category.toLowerCase().includes('grocery'))
          ) &&
          (!isDsuper || dsuperPrintEnabled)
        ) {
          printPreparationSlip(
            {
              ...editingOrder,
              items: newItemsAdded,
              round: (editingOrder.round || 1) + 1,
            },
            false
          );
        }
        fetchChannelOrders();
        fetchTables();
        if (selectedTable?._id) fetchTableOrders(selectedTable._id);
        setEditingOrder(null);
        setAuthorizedSuperAdminPassword('');
        setAuthorizedCancelCode('');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save order modifications');
    } finally {
      setSavingOrderEdit(false);
    }
  };

  // Start Append to Order Mode
  const handleStartAppendToOrder = () => {
    if (!editingOrder) return;
    const target = editingOrder;
    setAppendToOrder(target);
    setEditingOrder(null);
    const type = target.orderType || 'TAKEAWAY';
    setActiveChannel(type);
    setSearchParams({ channel: type });
    if (type === 'DINE_IN' || target.tableId) {
      const tbl = tables.find((t) => String(t._id) === String(target.tableId)) || selectedTable;
      if (tbl) setSelectedTable(tbl);
    } else {
      setSelectedTable(null);
      if (target.customerName) setCustomerName(target.customerName);
      if (target.customerPhone) setCustomerPhone(target.customerPhone);
      if (target.channelOrderRef) setChannelOrderRef(target.channelOrderRef);
    }
    setChannelView('MENU');
  };

  // Cancel Append Mode
  const handleCancelAppendToOrder = () => {
    setAppendToOrder(null);
    handleClearCart();
  };

  // Append Cart to Existing Order Handler
  const handleAddToExistingOrder = async (isKitchenOnly = false) => {
    if (!appendToOrder) return;
    if (cart.length === 0) {
      alert('Cart is empty. Please select items from the menu to append to this order.');
      return;
    }
    setSubmittingAction(true);
    try {
      const existingItems = (appendToOrder.items || []).map((c) => ({
        menuItemId: c.menuItemId || c._id,
        groceryItemId: c.groceryItemId,
        isGrocery: Boolean(c.isGrocery),
        barcode: c.barcode,
        name: c.name,
        portion: c.portion || 'Portion',
        price: Number(c.price) || 0,
        quantity: Number(c.quantity) || 1,
        department: c.department || 'KITCHEN',
        category: c.category || '',
        specialInstructions: c.specialInstructions || '',
      }));
      const newItems = cart.map((c) => ({
        menuItemId: c.menuItemId,
        groceryItemId: c.groceryItemId,
        isGrocery: Boolean(c.isGrocery),
        barcode: c.barcode,
        name: c.name,
        portion: c.portion || 'Portion',
        price: c.price,
        quantity: c.quantity,
        department: c.department || 'KITCHEN',
        category: c.category || '',
        specialInstructions: c.specialInstructions || '',
      }));

      const combined = [...existingItems];
      newItems.forEach((c) => {
        const found = combined.find(
          (m) =>
            String(m.menuItemId) === String(c.menuItemId) &&
            (m.portion || 'Portion') === (c.portion || 'Portion') &&
            m.price === c.price
        );
        if (found) {
          found.quantity += c.quantity;
          if (c.specialInstructions) {
            found.specialInstructions = [found.specialInstructions, c.specialInstructions]
              .filter(Boolean)
              .join('; ');
          }
        } else {
          combined.push(c);
        }
      });

      const res = await axios.put(`/api/orders/${appendToOrder._id}/items`, {
        items: combined,
        newItems,
        isAppend: true,
        reason: `Added ${newItems.length} item(s) to Order #${appendToOrder.orderNumber}`,
      });

      if (res.data.success) {
        const updatedOrder = res.data.order || {
          ...appendToOrder,
          items: combined,
          total: combined.reduce((s, it) => s + it.price * it.quantity, 0),
        };
        if (
          newItems.some(
            (it) =>
              !it.isGrocery &&
              !it.groceryItemId &&
              (!it.category || !it.category.toLowerCase().includes('grocery'))
          ) &&
          (!isDsuper || dsuperPrintEnabled)
        ) {
          printPreparationSlip(
            {
              ...updatedOrder,
              items: newItems,
              round: (appendToOrder.round || 1) + 1,
            },
            true
          );
        }
        handleClearCart();
        setAppendToOrder(null);
        fetchTables();
        fetchChannelOrders();
        if (selectedTable?._id) fetchTableOrders(selectedTable._id);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to append items to existing order');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Update Item Quantity directly on Active Order
  const handleUpdateOrderQuantity = async (target, newQty) => {
    if (newQty < 1) {
      handlePromptRemoveItem(target);
      return;
    }
    try {
      let order = (tableOrdersData?.orders || []).find(
        (o) => String(o._id) === String(target.orderId) || String(o.orderNumber) === String(target.orderNumber)
      );
      if (!order) {
        order = (channelOrders || []).find(
          (o) => String(o._id) === String(target.orderId) || String(o.orderNumber) === String(target.orderNumber)
        );
      }
      if (!order && editingOrder && (String(editingOrder._id) === String(target.orderId) || String(editingOrder.orderNumber) === String(target.orderNumber))) {
        order = editingOrder;
      }
      if (!order) {
        alert('Order not found');
        return;
      }
      const itemIdx = target.itemIndex !== undefined ? target.itemIndex : (order.items || []).findIndex((i) => i.name === target.name);
      if (itemIdx < 0) {
        alert('Item not found in order');
        return;
      }
      const updatedItems = (order.items || []).map((it, idx) => (idx === itemIdx ? { ...it, quantity: newQty } : it));
      const res = await axios.put(`/api/orders/${order._id}/items`, {
        items: updatedItems,
        reason: `Quantity changed to ${newQty} by customer request`,
      });
      if (res.data.success) {
        fetchChannelOrders();
        fetchTables();
        if (selectedTable?._id) fetchTableOrders(selectedTable._id);
        if (editingOrder && String(editingOrder._id) === String(order._id)) {
          setEditingOrder(res.data.order);
          setEditingOrderItems((res.data.order.items || []).map((it) => ({ ...it })));
        }
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update item quantity');
    }
  };

  // Quick Note Suggestions based on item type
  const getQuickNoteSuggestions = (item) => {
    if (!item) return ['Takeaway pack', 'Warm / Heat'];
    const dept = (item.department || '').toUpperCase();
    const name = (item.name || '').toLowerCase();
    const cat = (item.category || '').toLowerCase();
    if (
      dept === 'JUICE' ||
      name.includes('juice') ||
      name.includes('shake') ||
      name.includes('ice cream') ||
      cat.includes('beverage') ||
      cat.includes('dessert') ||
      cat.includes('drink')
    ) {
      return ['Less ice', 'No ice', 'Less sweet', 'No sugar', 'Extra scoop', 'Takeaway pack'];
    }
    if (
      dept === 'BUN' ||
      name.includes('bun') ||
      name.includes('roll') ||
      name.includes('samosa') ||
      name.includes('roti') ||
      name.includes('burger')
    ) {
      return ['Warm / Heat', 'Extra spicy', 'Less spicy', 'No onion', 'Extra sauce', 'Takeaway pack'];
    }
    return ['Low spicy', 'Extra spicy', 'No spicy', 'No onion', 'Extra sauce', 'Takeaway pack'];
  };

  // Toggle quick tag on editing order item
  const handleToggleItemTag = (idx, tag) => {
    setEditingOrderItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const currentTags = (it.specialInstructions || '').split(',').map((s) => s.trim()).filter(Boolean);
        const tagIdx = currentTags.findIndex((s) => s.toLowerCase() === tag.toLowerCase());
        let updated;
        if (tagIdx >= 0) {
          updated = currentTags.filter((_, tIdx) => tIdx !== tagIdx);
        } else {
          updated = [...currentTags, tag];
        }
        return { ...it, specialInstructions: updated.join(', ') };
      })
    );
  };

  // Search filtered items for editing order modal
  const filteredSearchForEdit = useMemo(() => {
    if (!editSearchQuery.trim()) return [];
    const q = editSearchQuery.toLowerCase().trim();
    const menuMatches = (menuItems || [])
      .filter((m) => m.isAvailable !== false && (m.name.toLowerCase().includes(q) || (m.code && m.code.toLowerCase().includes(q)) || (m.category && m.category.toLowerCase().includes(q))))
      .slice(0, 10);
    const groceryMatches = (groceryItems || [])
      .filter((g) => g.isAvailable !== false && (g.name.toLowerCase().includes(q) || (g.barcode && g.barcode.toLowerCase().includes(q)) || (g.category && g.category.toLowerCase().includes(q))))
      .slice(0, 10);
    return [
      ...menuMatches.map((m) => ({ ...m, isGrocery: false })),
      ...groceryMatches.map((g) => ({ ...g, isGrocery: true })),
    ];
  }, [editSearchQuery, menuItems, groceryItems]);

  // Action: Send Order to Kitchen (Creates order & auto-prints Kitchen Preparation Slip)
  const handleSendToKitchen = async () => {
    if (cart.length === 0) {
      alert('Cart is empty. Please add items to place an order.');
      return;
    }

    if (activeChannel === 'DINE_IN' && !selectedTable) {
      alert('Please select a Dine-in table first.');
      return;
    }

    setSubmittingAction(true);
    try {
      const tableName = activeChannel === 'DINE_IN' && selectedTable
        ? selectedTable.name
        : activeChannel === 'UBEREATS'
        ? (channelOrderRef ? `UberEats (${channelOrderRef})` : 'UberEats')
        : activeChannel === 'PICKME'
        ? (channelOrderRef ? `PickMe (${channelOrderRef})` : 'PickMe')
        : (customerName ? `Takeaway (${customerName})` : 'Takeaway');
      const staffName = selectedWaiter || user?.name || user?.username || 'Staff';

      const payload = {
        orderType: activeChannel,
        tableId: activeChannel === 'DINE_IN' ? selectedTable._id : undefined,
        tableName,
        tableNameSnapshot: tableName,
        waiterName: staffName,
        waiterNameSnapshot: staffName,
        customerName,
        customerPhone,
        channelOrderRef,
        specialInstructions: orderInstructions,
        priority: orderPriority,
        autoApprove: true, // Admin direct placement immediately approves & creates prep tasks
        items: cart.map((i) => ({
          menuItemId: i.menuItemId,
          name: i.name,
          portion: i.portion || 'Portion',
          price: i.price,
          quantity: i.quantity,
          specialInstructions: i.specialInstructions,
        })),
      };

      const res = await axios.post('/api/orders', payload);
      if (res.data.success) {
        const order = {
          ...res.data.order,
          tableNameSnapshot: res.data.order?.tableNameSnapshot || tableName,
          tableName: res.data.order?.tableName || tableName,
          waiterNameSnapshot: res.data.order?.waiterNameSnapshot || staffName,
          waiterName: res.data.order?.waiterName || staffName,
        };
        // Auto-print kitchen note slip
        if (!isDsuper || dsuperPrintEnabled) {
          printPreparationSlip(order, true);
        }

        // Reset cart
        handleClearCart();
        fetchTables();
        fetchChannelOrders();
        if (selectedTable) fetchTableOrders(selectedTable._id);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to send order to kitchen');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Open Checkout Modal
  const openCheckout = (target, orderData = null) => {
    setCheckoutTarget(target);
    setDiscount(0);
    setDiscountPercent('');
    setPaymentMethod('CASH');
    setAmountTendered('');
    setIsVatEnabled(false);
    setNoteAmounts({});

    if (target === 'CHANNEL_ORDER' && orderData) {
      setSelectedChannelOrder(orderData);
    }
    setShowCheckoutModal(true);
  };

  // Collect all active special notes for the current checkout target
  const activeSpecialNotes = useMemo(() => {
    const list = [];
    if (!showCheckoutModal) return list;

    if (checkoutTarget === 'CART') {
      cart.forEach((item, idx) => {
        if (item.specialInstructions && item.specialInstructions.trim()) {
          list.push({
            id: `cart_item_${item.cartId || idx}`,
            type: 'ITEM',
            name: item.name,
            note: item.specialInstructions.trim(),
            quantity: item.quantity,
            cartId: item.cartId,
          });
        }
      });
      if (orderInstructions && orderInstructions.trim()) {
        list.push({
          id: 'cart_order_note',
          type: 'ORDER',
          name: 'Order Special Note',
          note: orderInstructions.trim(),
        });
      }
    } else if (checkoutTarget === 'TABLE') {
      if (tableOrdersData) {
        const items = tableOrdersData.aggregatedItems || [];
        items.forEach((item, idx) => {
          if (item.specialInstructions && item.specialInstructions.trim()) {
            list.push({
              id: `table_item_${idx}`,
              type: 'ITEM',
              name: item.name,
              note: item.specialInstructions.trim(),
              quantity: item.quantity,
              orderNumber: item.orderNumber,
            });
          }
        });

        const orders = tableOrdersData.orders || [];
        orders.forEach((ord) => {
          if (ord.specialInstructions && ord.specialInstructions.trim()) {
            list.push({
              id: `table_order_${ord._id}`,
              type: 'ORDER',
              name: `Order #${ord.orderNumber} Note`,
              note: ord.specialInstructions.trim(),
            });
          }
        });
      }
    } else if (checkoutTarget === 'CHANNEL_ORDER') {
      if (selectedChannelOrder) {
        const items = selectedChannelOrder.items || [];
        items.forEach((item, idx) => {
          if (item.specialInstructions && item.specialInstructions.trim()) {
            list.push({
              id: `channel_item_${idx}`,
              type: 'ITEM',
              name: item.name,
              note: item.specialInstructions.trim(),
              quantity: item.quantity,
            });
          }
        });
        if (selectedChannelOrder.specialInstructions && selectedChannelOrder.specialInstructions.trim()) {
          list.push({
            id: 'channel_order_note',
            type: 'ORDER',
            name: 'Order Special Note',
            note: selectedChannelOrder.specialInstructions.trim(),
          });
        }
      }
    }

    return list;
  }, [showCheckoutModal, checkoutTarget, cart, orderInstructions, tableOrdersData, selectedChannelOrder]);

  // Handlers for optional discount percentage and amount
  const handleDiscountPercentChange = (val, subtotalVal) => {
    setDiscountPercent(val);
    const num = parseFloat(val);
    if (!isNaN(num) && num > 0 && subtotalVal > 0) {
      const calculated = Math.round(((subtotalVal * num) / 100) * 100) / 100;
      setDiscount(Math.min(subtotalVal, calculated));
    } else {
      setDiscount(0);
    }
  };

  const handleDiscountAmountChange = (val, subtotalVal) => {
    setDiscount(val);
    const num = parseFloat(val);
    if (!isNaN(num) && num > 0 && subtotalVal > 0) {
      const pct = Math.round(((Math.min(subtotalVal, num) / subtotalVal) * 100) * 10) / 10;
      setDiscountPercent(String(pct));
    } else {
      setDiscountPercent('');
    }
  };



  // Compute checkout modal calculations
  const checkoutBaseSubtotal =
    checkoutTarget === 'CART'
      ? cartSubtotal
      : checkoutTarget === 'TABLE'
      ? tableOrdersData?.subtotal || tableOrdersData?.total || 0
      : selectedChannelOrder?.subtotal || selectedChannelOrder?.total || 0;

  const specialNotesExtraTotal = activeSpecialNotes.reduce((sum, n) => {
    const amt = parseFloat(noteAmounts[n.id]) || 0;
    return sum + Math.max(0, amt);
  }, 0);

  const checkoutSubtotal = checkoutBaseSubtotal + specialNotesExtraTotal;

  const pctNum = parseFloat(discountPercent) || 0;
  let finalCalculatedDiscount = Number(discount) || 0;
  if (pctNum > 0 && finalCalculatedDiscount === 0 && checkoutSubtotal > 0) {
    finalCalculatedDiscount = Math.round(((checkoutSubtotal * pctNum) / 100) * 100) / 100;
  }

  const checkoutTaxableAmount = Math.max(0, checkoutSubtotal - finalCalculatedDiscount);
  const checkoutVatAmount = isVatEnabled
    ? Math.round(((checkoutTaxableAmount * 18) / 100) * 100) / 100
    : 0;

  const checkoutGrandTotal = Math.max(0, checkoutTaxableAmount + checkoutVatAmount);
  const tenderedNum = Number(amountTendered);
  const isTenderedEntered = amountTendered !== '' && !isNaN(tenderedNum);
  const checkoutBalance = isTenderedEntered ? tenderedNum - checkoutGrandTotal : 0;
  const checkoutChange = paymentMethod === 'CASH' ? Math.max(0, checkoutBalance) : 0;

  // Action: Complete Payment & Settle Sale (Prints Final Customer Receipt)
  const handleCompletePayment = async () => {
    setSubmittingAction(true);
    try {
      let finalSale = null;

      const specialNoteCharges = activeSpecialNotes
        .filter((sn) => (parseFloat(noteAmounts[sn.id]) || 0) > 0)
        .map((sn) => ({
          id: sn.id,
          type: sn.type,
          name: sn.name,
          note: sn.note,
          quantity: sn.quantity || 1,
          amount: parseFloat(noteAmounts[sn.id]) || 0,
          cartId: sn.cartId,
        }));

      const finalDiscount = finalCalculatedDiscount;
      const tendered = Number(amountTendered) || checkoutGrandTotal;

      const settlementPayload = {
        paymentMethod,
        amountTendered: tendered,
        discount: finalDiscount,
        discountPercentage: pctNum,
        tax: checkoutVatAmount,
        specialNotesExtra: specialNotesExtraTotal,
        specialNoteCharges,
        customerId: selectedCustomerId || undefined,
        customerName: customerName ? customerName.trim() : undefined,
        customerPhone: customerPhone ? customerPhone.trim() : undefined,
      };

      if (checkoutTarget === 'CART') {
        const cartTableName = activeChannel === 'DINE_IN' && selectedTable
          ? selectedTable.name
          : activeChannel === 'UBEREATS'
          ? (channelOrderRef ? `UberEats (${channelOrderRef})` : 'UberEats')
          : activeChannel === 'PICKME'
          ? (channelOrderRef ? `PickMe (${channelOrderRef})` : 'PickMe')
          : (customerName ? `Takeaway (${customerName})` : 'Takeaway');
        const staffName = selectedWaiter || user?.name || user?.username || 'Staff';

        // 1. First create the approved order
        const orderRes = await axios.post('/api/orders', {
          orderType: activeChannel,
          tableId: activeChannel === 'DINE_IN' ? selectedTable?._id : undefined,
          tableName: cartTableName,
          tableNameSnapshot: cartTableName,
          waiterName: staffName,
          waiterNameSnapshot: staffName,
          customerName,
          customerPhone,
          channelOrderRef,
          specialInstructions: orderInstructions,
          priority: orderPriority,
          autoApprove: true,
          items: cart.map((i) => ({
            menuItemId: i.menuItemId,
            name: i.name,
            portion: i.portion || 'Portion',
            price: i.price,
            quantity: i.quantity,
            specialInstructions: i.specialInstructions,
          })),
        });

        if (!orderRes.data.success) throw new Error('Order creation failed');
        const order = {
          ...orderRes.data.order,
          tableNameSnapshot: orderRes.data.order?.tableNameSnapshot || cartTableName,
          tableName: orderRes.data.order?.tableName || cartTableName,
          waiterNameSnapshot: orderRes.data.order?.waiterNameSnapshot || staffName,
          waiterName: orderRes.data.order?.waiterName || staffName,
        };

        // Auto-print kitchen slip
        if (!isDsuper || dsuperPrintEnabled) {
          printPreparationSlip(order, false);
        }

        // 2. Immediately settle this order
        const settleRes = await axios.post('/api/pos/settle-orders', {
          orderId: order._id,
          ...settlementPayload,
        });

        if (settleRes.data.success) {
          finalSale = settleRes.data.sale;
          handleClearCart();
          if (activeChannel === 'DINE_IN') setChannelView('TABLES');
        }
      } else if (checkoutTarget === 'TABLE') {
        if (!selectedTable || !tableOrdersData) return;

        const res = await axios.post('/api/pos/settle-table', {
          tableId: selectedTable._id,
          ...settlementPayload,
        });

        if (res.data.success) {
          finalSale = res.data.sale;
          setTableOrdersData(null);
          setSelectedTable(null);
          setChannelView('TABLES');
        }
      } else if (checkoutTarget === 'CHANNEL_ORDER') {
        if (!selectedChannelOrder) return;

        const res = await axios.post('/api/pos/settle-orders', {
          orderId: selectedChannelOrder._id,
          ...settlementPayload,
        });

        if (res.data.success) {
          finalSale = res.data.sale;
          setSelectedChannelOrder(null);
        }
      }

      if (finalSale) {
        // Trigger customer final receipt printing automatically
        if (!isDsuper || dsuperPrintEnabled) {
          printCustomerReceipt(finalSale, true);
        }

        setShowCheckoutModal(false);
        fetchTables();
        fetchChannelOrders();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to complete sale');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Numberpad key press handler for payment settlement
  const handleNumpadPress = (val) => {
    if (val === 'CLEAR') {
      setAmountTendered('');
    } else if (val === 'BACK') {
      setAmountTendered((prev) => {
        const str = String(prev || '').trim();
        return str.length > 1 ? str.slice(0, -1) : '';
      });
    } else if (val === 'EXACT') {
      setAmountTendered(String(checkoutGrandTotal));
    } else if (typeof val === 'number' && val >= 100) {
      setAmountTendered((prev) => {
        const current = parseFloat(prev) || 0;
        return String(current + val);
      });
    } else if (val === '00') {
      setAmountTendered((prev) => {
        const str = String(prev || '').trim();
        if (!str || str === '0') return '0';
        return str + '00';
      });
    } else if (val === '.') {
      setAmountTendered((prev) => {
        const str = String(prev || '').trim();
        if (str.includes('.')) return str;
        return str ? str + '.' : '0.';
      });
    } else {
      // Single digit 0-9
      setAmountTendered((prev) => {
        const str = String(prev || '').trim();
        if (str === '0') return String(val);
        return str + String(val);
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Real-time Waiter Order Notification Banner in POS */}
      {pendingOrdersCount > 0 && (
        <div
          onClick={() => navigate('/admin/order-receive')}
          className="cursor-pointer bg-gradient-to-r from-orange-600 via-amber-600 to-orange-500 text-white p-3 md:p-3.5 rounded-2xl flex items-center justify-between shadow-xl shadow-orange-500/20 border border-orange-400/40 hover:brightness-110 transition-all animate-pulse"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 text-white animate-bounce" />
            </div>
            <div>
              <p className="text-sm font-black tracking-wide">
                🔔 {pendingOrdersCount} New Waiter Order{pendingOrdersCount > 1 ? 's' : ''} Received!
              </p>
              <p className="text-[11px] text-orange-100 font-medium">
                Click to open Order Receive queue and dispatch to kitchen.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold bg-white/20 hover:bg-white/30 px-3.5 py-1.5 rounded-xl transition-all shrink-0">
            <span>View & Approve</span>
            <span>→</span>
          </div>
        </div>
      )}
      {/* Top Channel Bar */}
      <div className="bg-[#141419] p-3 md:p-4 rounded-2xl border border-[#24242E] flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
        {/* Channel Selection Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1 max-w-2xl">
          {/* Dine In */}
          <button
            type="button"
            onClick={() => {
              setActiveChannel('DINE_IN');
              setChannelView('TABLES');
              setSearchParams({ channel: 'DINE_IN' });
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-bold text-xs transition-all ${
              activeChannel === 'DINE_IN'
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30 border border-blue-400'
                : 'bg-[#1C1C24] text-neutral-400 hover:text-white border border-[#2A2A38] hover:border-blue-500/40'
            }`}
          >
            <Utensils className="w-4 h-4" />
            <span>Dine In</span>
          </button>

          {/* Takeaway */}
          <button
            type="button"
            onClick={() => {
              setActiveChannel('TAKEAWAY');
              setChannelView('MENU');
              setSearchParams({ channel: 'TAKEAWAY' });
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-bold text-xs transition-all ${
              activeChannel === 'TAKEAWAY'
                ? 'bg-[#FF6B00] text-white shadow-lg shadow-orange-500/30 border border-orange-400'
                : 'bg-[#1C1C24] text-neutral-400 hover:text-white border border-[#2A2A38] hover:border-orange-500/40'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Take Away</span>
          </button>

          {/* Uber Eats */}
          <button
            type="button"
            onClick={() => {
              setActiveChannel('UBEREATS');
              setChannelView('MENU');
              setSearchParams({ channel: 'UBEREATS' });
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-bold text-xs transition-all ${
              activeChannel === 'UBEREATS'
                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 border border-emerald-400'
                : 'bg-[#1C1C24] text-neutral-400 hover:text-white border border-[#2A2A38] hover:border-emerald-500/40'
            }`}
          >
            <Car className="w-4 h-4" />
            <span>Uber Eats</span>
          </button>

          {/* PickMe */}
          <button
            type="button"
            onClick={() => {
              setActiveChannel('PICKME');
              setChannelView('MENU');
              setSearchParams({ channel: 'PICKME' });
            }}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl font-bold text-xs transition-all ${
              activeChannel === 'PICKME'
                ? 'bg-amber-500 text-black font-black shadow-lg shadow-amber-500/30 border border-amber-300'
                : 'bg-[#1C1C24] text-neutral-400 hover:text-white border border-[#2A2A38] hover:border-amber-500/40'
            }`}
          >
            <Bike className="w-4 h-4" />
            <span>PickMe</span>
          </button>
        </div>

        {/* Channel Sub-Tabs & Refresh */}
        <div className="flex items-center justify-between md:justify-end gap-2">
          {/* Sub-view switcher for Dine-In */}
          {activeChannel === 'DINE_IN' && (
            <div className="flex bg-[#1C1C24] p-1 rounded-xl border border-[#2B2B38] text-xs">
              <button
                type="button"
                onClick={() => setChannelView('TABLES')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  channelView !== 'MENU'
                    ? 'bg-[#2E2E3C] text-white shadow'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Table Layout & Billing
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!selectedTable) {
                    alert('Please select a table first from Table Layout.');
                    return;
                  }
                  setChannelView('MENU');
                }}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                  channelView === 'MENU'
                    ? 'bg-[#2E2E3C] text-white shadow'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <span>Take Order (Menu)</span>
                {selectedTable && (
                  <span className="text-[10px] text-amber-400 font-extrabold bg-amber-500/10 px-1.5 py-0.2 rounded border border-amber-500/20">
                    {selectedTable.name}
                  </span>
                )}
              </button>
            </div>
          )}

          {activeChannel !== 'DINE_IN' && (
            <div className="flex bg-[#1C1C24] p-1 rounded-xl border border-[#2B2B38] text-xs">
              <button
                type="button"
                onClick={() => setChannelView('MENU')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                  channelView === 'MENU'
                    ? 'bg-[#2E2E3C] text-white shadow'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                Place Order (Menu)
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannelView('ACTIVE_ORDERS');
                  fetchChannelOrders();
                }}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                  channelView === 'ACTIVE_ORDERS'
                    ? 'bg-[#2E2E3C] text-white shadow'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                <span>Active Queue</span>
                {channelOrders.length > 0 && (
                  <span className="w-4 h-4 rounded-full bg-[#FF6B00] text-white text-[10px] flex items-center justify-center font-bold">
                    {channelOrders.length}
                  </span>
                )}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              fetchTables();
              fetchChannelOrders();
              if (selectedTable) fetchTableOrders(selectedTable._id);
            }}
            className="p-2 bg-[#1C1C24] hover:bg-[#252530] text-neutral-300 rounded-xl border border-[#2A2A38] transition-all"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* VIEW 1: DINE-IN TABLE SELECTION & SETTLEMENT */}
      {activeChannel === 'DINE_IN' && channelView !== 'MENU' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Table Layout (5 cols) */}
          <div className="lg:col-span-5 bg-[#141418] border border-[#24242E] rounded-2xl p-4 flex flex-col space-y-3">
            <div className="flex justify-between items-center pb-2 border-b border-[#24242E]">
              <h3 className="font-bold text-xs uppercase tracking-wider text-white flex items-center gap-2">
                <Grid className="w-4 h-4 text-blue-400" />
                <span>SELECT DINE-IN TABLE</span>
              </h3>
              <span className="text-xs text-neutral-400">
                {tables.filter((t) => t.hasActiveOrder).length} Occupied
              </span>
            </div>

            {/* Floor Filter Tabs */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedTableFloor('ALL')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all ${
                  selectedTableFloor === 'ALL'
                    ? 'bg-blue-600 text-white shadow'
                    : 'bg-[#1C1C24] text-neutral-400 hover:text-white border border-[#2A2A38]'
                }`}
              >
                All Floors
              </button>
              {Array.from(new Set(tables.map((t) => t.floor || 'Ground Floor'))).map((fl) => (
                <button
                  key={fl}
                  type="button"
                  onClick={() => setSelectedTableFloor(fl)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all ${
                    selectedTableFloor === fl
                      ? 'bg-blue-600 text-white shadow'
                      : 'bg-[#1C1C24] text-neutral-400 hover:text-white border border-[#2A2A38]'
                  }`}
                >
                  {fl}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 overflow-y-auto max-h-[600px] pr-1">
              {tables
                .filter(
                  (tbl) =>
                    selectedTableFloor === 'ALL' ||
                    (tbl.floor || 'Ground Floor') === selectedTableFloor
                )
                .map((tbl) => {
                  const isSelected = selectedTable?._id === tbl._id;
                  const hasOrder = tbl.hasActiveOrder;
                  const isDisabled = tbl.status === 'DISABLED';

                  return (
                    <button
                      key={tbl._id}
                      disabled={isDisabled}
                      onClick={() => handleSelectTable(tbl)}
                      className={`p-3 rounded-xl border text-left transition-all relative flex flex-col justify-between ${
                        isSelected
                          ? 'bg-gradient-to-br from-blue-600 to-blue-700 text-white border-white/40 shadow-lg shadow-blue-500/25 scale-[1.02]'
                          : hasOrder
                          ? 'bg-gradient-to-br from-[#281413] to-[#1C1414] border-rose-500/50 hover:border-rose-400 text-rose-100 shadow-md'
                          : 'bg-[#1C1C24] border-[#2A2A38] hover:border-emerald-500/40 text-neutral-300'
                      } ${isDisabled ? 'opacity-40 cursor-not-allowed' : ''} ${
                        isTouchMode ? 'min-h-[95px]' : 'min-h-[85px]'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <span
                          className={`text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                            isSelected
                              ? 'bg-white/20 text-white'
                              : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                          }`}
                        >
                          {tbl.floor || 'Ground Floor'}
                        </span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isSelected
                              ? 'bg-white'
                              : hasOrder
                              ? 'bg-rose-500 animate-pulse'
                              : 'bg-emerald-500'
                          }`}
                        ></span>
                      </div>

                      <p className="font-black text-sm text-white mt-1 truncate">{tbl.name}</p>

                      <div className="mt-2 pt-1 border-t border-white/10 flex justify-between items-center text-[10px]">
                        <span className={isSelected ? 'text-white/80' : 'text-neutral-400'}>
                          {tbl.capacity} Seats
                        </span>
                        {hasOrder ? (
                          <span className="font-extrabold text-amber-300">
                            Rs. {tbl.activeOrdersTotal?.toLocaleString()}
                          </span>
                        ) : (
                          <span
                            className={isSelected ? 'text-white' : 'text-emerald-400 font-semibold'}
                          >
                            Free
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>

          {/* Right: Active Table Orders & Bill Settlement (7 cols) */}
          <div className="lg:col-span-7 bg-[#141418] border border-[#24242E] rounded-2xl p-5 flex flex-col justify-between space-y-4">
            {!selectedTable ? (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-neutral-500 space-y-3">
                <div className="w-16 h-16 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center text-2xl text-neutral-600">
                  🍽
                </div>
                <h3 className="font-bold text-base text-neutral-300">No Table Selected</h3>
                <p className="text-xs max-w-xs text-neutral-500">
                  Select an active table on the left to view orders and settle payment, or place a new order.
                </p>
              </div>
            ) : loadingOrders ? (
              <div className="flex-1 flex items-center justify-center p-12">
                <div className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : !tableOrdersData || !tableOrdersData.orders || tableOrdersData.orders.length === 0 || tableOrdersData.ordersCount === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center text-xl font-bold">
                  ✓
                </div>
                <h3 className="font-bold text-base text-white">Table: {selectedTable?.name || tableOrdersData?.table?.name || 'Selected Table'}</h3>
                <p className="text-xs text-emerald-400 font-semibold">Table is Currently Available</p>
                <button
                  type="button"
                  onClick={() => {
                    setChannelView('MENU');
                  }}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow transition-all flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Take Order for {selectedTable?.name || tableOrdersData?.table?.name || 'Table'} (Menu)</span>
                </button>
              </div>
            ) : (
              <>
                {/* Table Header Info */}
                <div className="bg-[#1C1C24] p-3.5 rounded-xl border border-[#2B2B38] flex justify-between items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-lg text-white font-display">
                        {tableOrdersData.table?.name || selectedTable?.name || 'Table'}
                      </span>
                      <span className="text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30 px-2 py-0.5 rounded-full">
                        {tableOrdersData.ordersCount ?? tableOrdersData.orders?.length ?? 0} Active Order(s)
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap mt-1">
                      {(tableOrdersData.orders || []).map((o) => (
                        <div key={o._id} className="flex items-center gap-1.5 bg-[#141418] px-2.5 py-0.5 rounded-lg border border-[#2B2B38] text-[11px]">
                          <span className="font-bold text-white">#{o.orderNumber}</span>
                          <button
                            type="button"
                            onClick={() => handlePromptCancelOrder(o._id, o.orderNumber, o.orderType || 'DINE_IN')}
                            title={`Cancel Order #${o.orderNumber}`}
                            className="text-neutral-500 hover:text-rose-400 transition-colors p-0.5"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-[10px] text-neutral-400 uppercase font-semibold">Total Items</p>
                    <p className="font-extrabold text-sm text-white">
                      {(tableOrdersData.aggregatedItems || []).length} items
                    </p>
                  </div>
                </div>

                {/* Aggregated Item Lines */}
                <div className="overflow-y-auto max-h-56 space-y-1.5 pr-1">
                  <div className="flex justify-between text-[11px] font-bold text-neutral-400 px-2 uppercase pb-1 border-b border-[#24242E]">
                    <span>Item</span>
                    <span className="text-center">Qty</span>
                    <span className="text-right">Total</span>
                  </div>

                  {(tableOrdersData.aggregatedItems || []).map((it, idx) => (
                    <div
                      key={idx}
                      className="flex justify-between items-center p-2 rounded-lg bg-[#191920] border border-[#252532] text-xs hover:bg-[#20202A] transition-colors"
                    >
                      <div className="flex-1 pr-2">
                        <p className="font-bold text-white leading-tight">{it.name}</p>
                        <p className="text-[10px] text-neutral-400">
                          Order #{it.orderNumber} • {it.department}
                        </p>
                        {it.specialInstructions && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded">
                            📝 {it.specialInstructions}
                          </div>
                        )}
                      </div>

                      <div className="w-12 text-center font-extrabold text-neutral-300">
                        x{it.quantity}
                      </div>

                      <div className="w-24 text-right font-bold text-neutral-200">
                        Rs. {(it.total || 0).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Summary & Dual Settle / Add Items Buttons */}
                <div className="bg-[#191920] p-4 rounded-xl border border-[#262634] space-y-3">
                  <div className="flex justify-between items-center text-sm font-black pb-2 border-b border-[#2B2B38]">
                    <span className="text-neutral-300 uppercase tracking-wider">NET BILL TOTAL:</span>
                    <span className="text-2xl text-[#FF6B00] font-display">
                      Rs. {(tableOrdersData.total ?? tableOrdersData.totalAmount ?? 0).toLocaleString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setChannelView('MENU')}
                      className={`w-full bg-[#242430] hover:bg-[#303040] text-neutral-200 hover:text-white py-3 px-3 rounded-xl font-bold text-xs border border-[#3A3A4C] flex items-center justify-center gap-1.5 transition-all ${
                        isTouchMode ? 'h-14 text-sm' : ''
                      }`}
                    >
                      <Plus className="w-4 h-4 text-blue-400" />
                      <span>Add More Items</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openCheckout('TABLE')}
                      className={`w-full bg-gradient-to-r from-[#FF6B00] to-[#FF8A33] hover:from-[#E55A00] hover:to-[#FF6B00] text-white py-3.5 px-4 rounded-xl font-black text-sm uppercase tracking-wider shadow-lg shadow-orange-500/30 flex items-center justify-center gap-1.5 transition-all active:scale-[0.99] ${
                        isTouchMode ? 'h-14 text-base' : ''
                      }`}
                    >
                      <Receipt className="w-4 h-4" />
                      <span>{isDsuper && !dsuperPrintEnabled ? 'Settle Payment' : 'Settle & Print Receipt'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: MENU & CART (Dine-In Menu, Takeaway, UberEats, PickMe) */}
      {(activeChannel !== 'DINE_IN' || channelView === 'MENU') && channelView === 'MENU' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Menu Catalog (8 Cols) */}
          <div className="lg:col-span-8 bg-[#141418] border border-[#24242E] rounded-2xl p-4 space-y-4 flex flex-col">
            {/* Search & Category Filter */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between pb-2 border-b border-[#24242E]">
              {/* Search */}
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
                <input
                  type="text"
                  placeholder="Search food, drinks, codes..."
                  value={menuSearch}
                  onChange={(e) => setMenuSearch(e.target.value)}
                  className={`w-full bg-[#1C1C24] border border-[#2A2A38] focus:border-[#FF6B00] rounded-xl pl-9 pr-4 text-xs text-white placeholder-neutral-500 outline-none ${
                    isTouchMode ? 'py-3 text-sm' : 'py-2'
                  }`}
                />
              </div>

              {/* Channel Indicator Badge */}
              <div className="flex items-center gap-2">
                {activeChannel === 'DINE_IN' && selectedTable && (
                  <button
                    type="button"
                    onClick={() => setChannelView('TABLES')}
                    className="text-xs font-bold px-3 py-1 rounded-full bg-blue-600/20 text-blue-300 border border-blue-500/40 hover:bg-blue-600/30 transition-all flex items-center gap-1.5"
                  >
                    <span>← Back to Tables</span>
                  </button>
                )}
                <span
                  className={`text-xs font-black uppercase px-3 py-1 rounded-full border ${
                    activeChannel === 'DINE_IN'
                      ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                      : activeChannel === 'UBEREATS'
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                      : activeChannel === 'PICKME'
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-orange-500/20 text-orange-400 border-orange-500/40'
                  }`}
                >
                  {activeChannel === 'DINE_IN'
                    ? `Dine-In (${selectedTable?.name || 'No Table'})`
                    : activeChannel === 'UBEREATS'
                    ? 'Uber Eats Menu'
                    : activeChannel === 'PICKME'
                    ? 'PickMe Menu'
                    : 'Takeaway Menu'}
                </span>
              </div>
            </div>

            {/* Barcode / Auto-Add Notification Toast */}
            {barcodeNotification && (
              <div
                className={`text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-2 animate-fadeIn shadow-lg ${
                  barcodeNotification.type === 'SUCCESS'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}
              >
                {barcodeNotification.type === 'SUCCESS' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <span>{barcodeNotification.message}</span>
              </div>
            )}

            {/* Portion Quick Filter Tabs */}
            <div className="flex items-center gap-1.5 bg-[#171720] p-1.5 rounded-xl border border-[#272736] shrink-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 px-2 shrink-0">
                Portion Size:
              </span>
              <div className="flex gap-1 overflow-x-auto no-scrollbar py-0.5">
                {[
                  { id: 'ALL', label: 'All Items', icon: '📋' },
                  { id: 'NORMAL', label: 'Normal', icon: '🍽️' },
                  { id: 'FULL', label: 'Full', icon: '🍲' },
                  { id: 'HALF', label: 'Half', icon: '🥣' },
                  { id: 'PORTION', label: 'Portion Only', icon: '🍛' },
                ].map((p) => {
                  const active = posPortionFilter === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPosPortionFilter(p.id)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20'
                          : 'text-neutral-400 hover:text-white hover:bg-[#20202C]'
                      }`}
                    >
                      <span>{p.icon}</span>
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Filter Chips */}
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                  selectedCategory === 'All'
                    ? 'bg-[#FF6B00] text-white shadow-md shadow-orange-500/20'
                    : 'bg-[#1C1C24] text-neutral-400 hover:text-white border border-[#2B2B38]'
                } ${isTouchMode ? 'py-2.5 px-4 text-sm' : ''}`}
              >
                All Items ({menuItems.length})
              </button>
              {categories.map((cat) => {
                const count = menuItems.filter((i) => i.category === cat.name).length;
                return (
                  <button
                    key={cat._id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.name)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                      selectedCategory === cat.name
                        ? 'bg-[#FF6B00] text-white shadow-md shadow-orange-500/20'
                        : 'bg-[#1C1C24] text-neutral-400 hover:text-white border border-[#2B2B38]'
                    } ${isTouchMode ? 'py-2.5 px-4 text-sm' : ''}`}
                  >
                    {cat.name} ({count})
                  </button>
                );
              })}
            </div>

            {/* Menu Items Grid */}
            {loadingMenu ? (
              <div className="flex-1 flex items-center justify-center p-12">
                <div className="w-8 h-8 border-3 border-[#FF6B00] border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : filteredMenuItems.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-neutral-500">
                <p className="text-sm font-semibold">No menu items found.</p>
              </div>
            ) : (
              <div
                className={`grid gap-3 overflow-y-auto max-h-[600px] pr-1 ${
                  isTouchMode
                    ? 'grid-cols-2 sm:grid-cols-3'
                    : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
                }`}
              >
                {filteredMenuItems.map((item) => {
                  const itemCartItems = cart.filter((i) => i.menuItemId === item._id);
                  const totalInCart = itemCartItems.reduce((sum, i) => sum + i.quantity, 0);
                  const isOut = !item.isAvailable;

                  const normalPrice = Number(item.portionPrices?.normal) || 0;
                  const portionPrice = Number(item.portionPrices?.portion) || 0;
                  const fullPrice = Number(item.portionPrices?.full) || 0;
                  const halfPrice = Number(item.portionPrices?.half) || 0;
                  const quarterPrice = Number(item.portionPrices?.quarter) || 0;
                  const withCheesePrice = Number(item.portionPrices?.withCheese) || 0;
                  const withoutCheesePrice = Number(item.portionPrices?.withoutCheese) || 0;

                  return (
                    <div
                      key={item._id}
                      className={`p-3 rounded-2xl border text-left flex flex-col justify-between transition-all relative overflow-hidden ${
                        totalInCart > 0
                          ? 'bg-gradient-to-br from-[#2D1B12] to-[#1C1412] border-[#FF6B00] shadow-md shadow-orange-500/10'
                          : 'bg-[#1C1C24] border-[#2A2A38] text-neutral-200'
                      } ${isOut ? 'opacity-40 pointer-events-none' : ''} ${
                        isTouchMode ? 'min-h-[140px] p-4' : 'min-h-[125px]'
                      }`}
                    >
                      {/* Total In Cart Badge */}
                      {totalInCart > 0 && (
                        <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#FF6B00] text-white text-xs font-black flex items-center justify-center shadow">
                          {totalInCart}
                        </div>
                      )}

                      <div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider block truncate">
                            {item.category || item.department}
                          </span>
                          {item.hasPortions && (
                            <span className="text-[8px] font-black uppercase px-1.5 py-0.2 rounded bg-orange-500/20 text-orange-400 border border-orange-500/30">
                              Multi-Size
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-xs text-white mt-0.5 line-clamp-2 leading-tight">
                          {item.name}
                        </p>
                      </div>

                      {/* Portions or Single Item Action Buttons */}
                      <div className="mt-2.5 pt-2 border-t border-neutral-800">
                        {item.hasPortions ? (
                          <div className="space-y-1.5">
                            <div className="grid grid-cols-2 gap-1.5">
                              {normalPrice > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(item, 'Normal', normalPrice)}
                                  className="py-1.5 px-1 rounded-xl bg-[#22222E] hover:bg-emerald-600 active:scale-95 text-white border border-[#313142] hover:border-emerald-500 text-center transition-all flex flex-col items-center justify-center group"
                                >
                                  <div className="flex items-center gap-1">
                                    <span className="text-[9px] text-emerald-400 group-hover:text-white font-black uppercase">
                                      Normal
                                    </span>
                                    {(() => {
                                      const c = itemCartItems.find((i) => i.portion === 'Normal');
                                      return c ? (
                                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-white text-[8px] font-black flex items-center justify-center">
                                          {c.quantity}
                                        </span>
                                      ) : null;
                                    })()}
                                  </div>
                                  <span className="text-[11px] font-bold text-neutral-200 group-hover:text-white">
                                    Rs. {normalPrice.toLocaleString()}
                                  </span>
                                </button>
                              )}

                              {portionPrice > 0 && !normalPrice && (
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(item, 'Portion', portionPrice)}
                                  className="py-1.5 px-1 rounded-xl bg-[#22222E] hover:bg-emerald-600 active:scale-95 text-white border border-[#313142] hover:border-emerald-500 text-center transition-all flex flex-col items-center justify-center group"
                                >
                                  <div className="flex items-center gap-1">
                                    <span className="text-[9px] text-emerald-400 group-hover:text-white font-black uppercase">
                                      Portion
                                    </span>
                                    {(() => {
                                      const c = itemCartItems.find((i) => i.portion === 'Portion');
                                      return c ? (
                                        <span className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-white text-[8px] font-black flex items-center justify-center">
                                          {c.quantity}
                                        </span>
                                      ) : null;
                                    })()}
                                  </div>
                                  <span className="text-[11px] font-bold text-neutral-200 group-hover:text-white">
                                    Rs. {portionPrice.toLocaleString()}
                                  </span>
                                </button>
                              )}

                              {fullPrice > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(item, 'Full', fullPrice)}
                                  className="py-1.5 px-1 rounded-xl bg-[#22222E] hover:bg-amber-600 active:scale-95 text-white border border-[#313142] hover:border-amber-500 text-center transition-all flex flex-col items-center justify-center group"
                                >
                                  <div className="flex items-center gap-1">
                                    <span className="text-[9px] text-amber-400 group-hover:text-white font-black uppercase">
                                      Full
                                    </span>
                                    {(() => {
                                      const c = itemCartItems.find((i) => i.portion === 'Full');
                                      return c ? (
                                        <span className="w-3.5 h-3.5 rounded-full bg-amber-500 text-white text-[8px] font-black flex items-center justify-center">
                                          {c.quantity}
                                        </span>
                                      ) : null;
                                    })()}
                                  </div>
                                  <span className="text-[11px] font-bold text-neutral-200 group-hover:text-white">
                                    Rs. {fullPrice.toLocaleString()}
                                  </span>
                                </button>
                              )}

                              {halfPrice > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(item, 'Half', halfPrice)}
                                  className="py-1.5 px-1 rounded-xl bg-[#22222E] hover:bg-cyan-600 active:scale-95 text-white border border-[#313142] hover:border-cyan-500 text-center transition-all flex flex-col items-center justify-center group"
                                >
                                  <div className="flex items-center gap-1">
                                    <span className="text-[9px] text-cyan-400 group-hover:text-white font-black uppercase">
                                      Half
                                    </span>
                                    {(() => {
                                      const c = itemCartItems.find((i) => i.portion === 'Half');
                                      return c ? (
                                        <span className="w-3.5 h-3.5 rounded-full bg-cyan-500 text-white text-[8px] font-black flex items-center justify-center">
                                          {c.quantity}
                                        </span>
                                      ) : null;
                                    })()}
                                  </div>
                                  <span className="text-[11px] font-bold text-neutral-200 group-hover:text-white">
                                    Rs. {halfPrice.toLocaleString()}
                                  </span>
                                </button>
                              )}

                              {quarterPrice > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(item, 'Quarter', quarterPrice)}
                                  className="py-1.5 px-1 rounded-xl bg-[#22222E] hover:bg-purple-600 active:scale-95 text-white border border-[#313142] hover:border-purple-500 text-center transition-all flex flex-col items-center justify-center group"
                                >
                                  <span className="text-[9px] text-purple-400 group-hover:text-white font-black uppercase">
                                    Quarter
                                  </span>
                                  <span className="text-[11px] font-bold text-neutral-200 group-hover:text-white">
                                    Rs. {quarterPrice.toLocaleString()}
                                  </span>
                                </button>
                              )}

                              {withCheesePrice > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(item, 'With Cheese', withCheesePrice)}
                                  className="py-1.5 px-1 rounded-xl bg-[#22222E] hover:bg-amber-600 active:scale-95 text-white border border-[#313142] hover:border-amber-500 text-center transition-all flex flex-col items-center justify-center group"
                                >
                                  <span className="text-[9px] text-amber-400 group-hover:text-white font-black uppercase">
                                    + Cheese
                                  </span>
                                  <span className="text-[11px] font-bold text-neutral-200 group-hover:text-white">
                                    Rs. {withCheesePrice.toLocaleString()}
                                  </span>
                                </button>
                              )}

                              {withoutCheesePrice > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleAddToCart(item, 'Without Cheese', withoutCheesePrice)}
                                  className="py-1.5 px-1 rounded-xl bg-[#22222E] hover:bg-neutral-600 active:scale-95 text-white border border-[#313142] hover:border-neutral-500 text-center transition-all flex flex-col items-center justify-center group"
                                >
                                  <span className="text-[9px] text-neutral-400 group-hover:text-white font-black uppercase">
                                    Plain
                                  </span>
                                  <span className="text-[11px] font-bold text-neutral-200 group-hover:text-white">
                                    Rs. {withoutCheesePrice.toLocaleString()}
                                  </span>
                                </button>
                              )}
                            </div>

                            {totalInCart > 0 && (
                              <p className="text-[10px] font-bold text-[#FF6B00] bg-[#1E1712] border border-[#FF6B00]/25 rounded-lg py-0.5 px-1 text-center truncate">
                                Added: {itemCartItems.map((c) => `${c.quantity}x ${c.portion}`).join(', ')}
                              </p>
                            )}
                          </div>
                        ) : (
                          /* Single Portion Item */
                          <div className="flex justify-between items-center">
                            <span className="font-black text-sm text-[#FF6B00]">
                              Rs. {item.price.toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAddToCart(item, item.name.includes('(Portion)') ? 'Portion' : 'Portion')}
                              className="px-2.5 py-1.5 rounded-xl bg-neutral-800 hover:bg-[#FF6B00] text-neutral-300 hover:text-white flex items-center gap-1 text-xs font-bold transition-all shadow"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{item.name.includes('(Portion)') ? 'Add Portion' : 'Add'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cart & Quick Order Panel (4 Cols) */}
          <div className="lg:col-span-4 lg:sticky lg:top-4 self-start bg-[#141418] border border-[#24242E] rounded-2xl p-4 flex flex-col max-h-[calc(100vh-5.5rem)] shadow-xl z-20">
            {/* Cart Header */}
            <div className="flex justify-between items-center pb-2.5 border-b border-[#24242E] shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#FF6B00]" />
                <h3 className="font-black text-sm text-white">ORDER CART</h3>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearCart}
                  className="text-[11px] text-rose-400 hover:text-rose-300 font-semibold"
                >
                  Clear All
                </button>
              )}
            </div>

            {/* Customer / Order Ref Input & Waiter Selection */}
            <div className="mt-2.5 mb-2.5 space-y-2 shrink-0">
              <div className="relative">
                <input
                  type="text"
                  placeholder={
                    activeChannel === 'DINE_IN'
                      ? `Dine-In Table: ${selectedTable?.name || 'No Table Selected'}`
                      : activeChannel === 'UBEREATS'
                      ? 'UberEats Order ID (e.g. #UB-9941)'
                      : activeChannel === 'PICKME'
                      ? 'PickMe Order ID (e.g. #PM-1234)'
                      : 'Search Customer Name or Phone (Optional)'
                  }
                  value={activeChannel === 'DINE_IN' ? selectedTable?.name || '' : customerName || channelOrderRef}
                  disabled={activeChannel === 'DINE_IN'}
                  onFocus={() => {
                    if (activeChannel === 'TAKEAWAY' && customers.length > 0) {
                      const q = (customerName || '').toLowerCase().trim();
                      const matched = q
                        ? customers.filter(
                            (c) =>
                              (c.name && c.name.toLowerCase().includes(q)) ||
                              (c.phone && c.phone.includes(q))
                          )
                        : customers.slice(0, 8);
                      setFilteredCustomers(matched);
                      setShowCustomerDropdown(matched.length > 0);
                    }
                  }}
                  onBlur={() => {
                    setTimeout(() => setShowCustomerDropdown(false), 180);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (activeChannel === 'TAKEAWAY') {
                      handleCustomerNameChange(val);
                      setChannelOrderRef(val);
                    } else {
                      setCustomerName(val);
                      setChannelOrderRef(val);
                    }
                  }}
                  className={`w-full bg-[#1C1C24] border border-[#2A2A38] focus:border-[#FF6B00] rounded-xl px-3 text-xs text-white placeholder-neutral-500 outline-none font-medium ${
                    isTouchMode ? 'py-2.5 text-sm' : 'py-2'
                  }`}
                />

                {activeChannel === 'TAKEAWAY' && showCustomerDropdown && filteredCustomers.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-50 bg-[#181820] border border-[#2F2F40] rounded-xl shadow-2xl max-h-52 overflow-y-auto divide-y divide-[#24242E]">
                    {filteredCustomers.map((cust) => (
                      <button
                        key={cust._id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectCustomer(cust);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-[#252532] transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{cust.name}</p>
                          {cust.phone && (
                            <p className="text-[10px] text-orange-400 font-medium">{cust.phone}</p>
                          )}
                        </div>
                        <span className="text-[10px] text-neutral-400 shrink-0">
                          {cust.totalOrders || 0} orders
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Waiter Selection Option */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-neutral-400">
                  <UserCheck className="w-3.5 h-3.5 text-[#FF6B00]" />
                </div>
                <select
                  id="pos-cart-waiter-select"
                  value={selectedWaiter}
                  onChange={(e) => setSelectedWaiter(e.target.value)}
                  className={`w-full bg-[#1C1C24] border border-[#2A2A38] focus:border-[#FF6B00] rounded-xl pl-9 pr-8 text-xs outline-none font-medium appearance-none cursor-pointer transition-all ${
                    isTouchMode ? 'py-2.5 text-sm' : 'py-2'
                  } ${!selectedWaiter ? 'text-neutral-400' : 'text-white font-semibold'}`}
                >
                  <option value="" className="bg-[#1C1C24] text-neutral-400">
                    -- Select Waiter (Default: {user?.name || 'Cashier'}) --
                  </option>
                  {waiters.map((w) => (
                    <option key={w._id || w.id || w.name} value={w.name} className="bg-[#1C1C24] text-white">
                      {w.name} {w.role === 'waiter' ? '(Waiter)' : `(${w.role})`}
                    </option>
                  ))}
                </select>
                <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-neutral-500">
                  <ChevronDown className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>

            {/* Cart Items List */}
            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[140px] max-h-[calc(100vh-25rem)]">
              {cart.length === 0 ? (
                <div className="py-6 text-center text-neutral-500 space-y-1">
                  <p className="text-xs font-semibold">Cart is empty</p>
                  <p className="text-[11px] text-neutral-600">
                    Tap items on the menu to build the order.
                  </p>
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.cartId}
                    className="p-2.5 rounded-xl bg-[#191920] border border-[#262634] space-y-1.5 text-xs"
                  >
                    <div className="flex justify-between items-start gap-1">
                      <div className="flex-1 pr-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-white leading-tight">{item.name}</span>
                          {item.portion && (
                            <span className={`text-[8px] font-black uppercase px-1.5 py-0.2 rounded border ${
                              item.portion.toLowerCase() === 'full'
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                                : item.portion.toLowerCase() === 'half'
                                ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            }`}>
                              {item.portion}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="font-bold text-[#FF6B00] shrink-0">
                        Rs. {(item.price * item.quantity).toLocaleString()}
                      </span>
                    </div>

                    {/* Quick Portion Switcher in Cart */}
                    {item.hasPortions && item.availablePortions && item.availablePortions.length > 1 && (
                      <div className="flex items-center gap-1.5 bg-[#141418] p-1 rounded-lg border border-[#262634]">
                        <span className="text-[9px] uppercase tracking-wider text-neutral-400 font-bold pl-0.5">Size:</span>
                        <div className="flex items-center gap-1 flex-wrap">
                          {item.availablePortions.map((p) => {
                            const isSelected = item.portion === p;
                            return (
                              <button
                                key={p}
                                type="button"
                                onClick={() => handleSwitchCartPortion(item.cartId, p)}
                                className={`text-[9px] font-bold px-2 py-0.5 rounded transition-all ${
                                  isSelected
                                    ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow'
                                    : 'bg-[#22222E] text-neutral-400 hover:text-white hover:bg-[#2C2C3D]'
                                }`}
                              >
                                {p}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Special note on item if present or Add note button */}
                    {item.specialInstructions ? (
                      <div className="flex items-center justify-between text-[11px] bg-amber-500/10 border border-amber-500/20 text-amber-300 rounded px-2 py-0.5">
                        <span className="italic truncate max-w-[200px]">📝 * {item.specialInstructions}</span>
                        <button
                          type="button"
                          onClick={() => setEditingCartItem(item)}
                          className="text-[10px] text-amber-400 hover:text-white font-bold ml-1"
                        >
                          Edit
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingCartItem(item)}
                        className="text-[10px] text-neutral-400 hover:text-amber-400 flex items-center gap-1 font-medium transition-colors"
                      >
                        <FileText className="w-3 h-3 text-neutral-500" />
                        + Add item note
                      </button>
                    )}

                    <div className="flex justify-between items-center pt-1 border-t border-neutral-800">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-neutral-400">
                          Rs. {item.price.toLocaleString()} ea
                        </span>

                        {/* Quantity Stepper */}
                        <div className="flex items-center gap-1 bg-[#141418] p-0.5 rounded-lg border border-[#2A2A38]">
                          <button
                            type="button"
                            onClick={() => handleUpdateQuantity(item.cartId, -1)}
                            className="w-5 h-5 rounded bg-[#242430] hover:bg-neutral-700 text-neutral-300 flex items-center justify-center font-bold"
                          >
                            <Minus className="w-2.5 h-2.5" />
                          </button>
                          <span className="w-5 text-center font-black text-xs text-white">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateQuantity(item.cartId, 1)}
                            className="w-5 h-5 rounded bg-[#FF6B00] hover:bg-[#E05A00] text-white flex items-center justify-center font-bold"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromCart(item.cartId)}
                            className="p-1 text-neutral-500 hover:text-rose-400"
                            title="Remove"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Cart Summary & Dual Actions (Pinned to bottom of cart card) */}
            <div className="shrink-0 sticky bottom-0 bg-[#141418] pt-2.5 border-t border-[#24242E] space-y-2.5 mt-auto z-10">
              <div className="bg-[#191920] p-3 rounded-xl border border-[#262634] space-y-2.5">
                <div className="flex justify-between items-center text-xs font-bold text-neutral-300">
                  <div className="flex items-center gap-1.5">
                    <span>Total Items: {cartItemCount}</span>
                    {selectedWaiter && (
                      <span className="text-[10px] text-blue-400 font-semibold truncate">
                        • {selectedWaiter}
                      </span>
                    )}
                  </div>
                  <span className="text-xl font-black text-[#FF6B00] font-display">
                    Rs. {cartSubtotal.toLocaleString()}
                  </span>
                </div>

                {/* Action 1: Send to Kitchen (Auto-prints Kitchen Receipt) */}
                <button
                  type="button"
                  disabled={cart.length === 0 || submittingAction}
                  onClick={handleSendToKitchen}
                  className={`w-full bg-[#242430] hover:bg-[#303040] text-white py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all border border-[#3A3A4C] disabled:opacity-50 ${
                    isTouchMode ? 'h-12 text-sm' : ''
                  }`}
                >
                  <Printer className={`w-4 h-4 ${isDsuper && !dsuperPrintEnabled ? 'text-neutral-400' : 'text-amber-400'}`} />
                  <span>
                    {isDsuper && !dsuperPrintEnabled
                      ? 'Send to Kitchen (No Print)'
                      : 'Send to Kitchen (Print Kitchen Slip)'}
                  </span>
                </button>

                {/* Action 2: Fast Pay & Complete (Prints Final Receipt) */}
                <button
                  type="button"
                  disabled={cart.length === 0 || submittingAction}
                  onClick={() => openCheckout('CART')}
                  className={`w-full bg-gradient-to-r from-[#FF6B00] to-[#FF8A33] hover:from-[#E55A00] hover:to-[#FF6B00] text-white py-3 px-3 rounded-xl font-black text-xs uppercase tracking-wider shadow-lg shadow-orange-500/25 flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-50 ${
                    isTouchMode ? 'h-14 text-base' : ''
                  }`}
                >
                  <Receipt className="w-4 h-4" />
                  <span>
                    {isDsuper && !dsuperPrintEnabled
                      ? 'Pay & Complete Order'
                      : 'Pay & Print Final Receipt'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Action Bar for Mobile & Smaller Screens (User does not need to scroll down) */}
      {cart.length > 0 && channelView === 'MENU' && (
        <div className="lg:hidden fixed bottom-4 left-3 right-3 z-40 bg-[#16161D]/95 backdrop-blur-md border border-[#2F2F40] rounded-2xl p-3 shadow-2xl flex items-center justify-between gap-2.5 animate-fadeIn">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[10px] text-neutral-400 font-bold uppercase truncate">
              <span>{cartItemCount} Items</span>
              {activeChannel === 'DINE_IN' && selectedTable && (
                <span className="text-[#FF6B00] font-black">• {selectedTable.name}</span>
              )}
              {selectedWaiter && (
                <span className="text-blue-400 font-semibold truncate">• {selectedWaiter}</span>
              )}
            </div>
            <p className="text-base font-black text-[#FF6B00] font-display">
              Rs. {cartSubtotal.toLocaleString()}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={cart.length === 0 || submittingAction}
              onClick={handleSendToKitchen}
              className="bg-[#242430] hover:bg-[#303040] active:scale-95 text-amber-400 border border-[#3A3A4C] px-3 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="text-[11px]">Kitchen</span>
            </button>
            <button
              type="button"
              disabled={cart.length === 0 || submittingAction}
              onClick={() => openCheckout('CART')}
              className="bg-gradient-to-r from-[#FF6B00] to-[#FF8A33] hover:from-[#E55A00] hover:to-[#FF6B00] active:scale-95 text-white px-3.5 py-2 rounded-xl font-black text-xs uppercase tracking-wider shadow-lg shadow-orange-500/30 flex items-center gap-1.5 transition-all"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span className="text-[11px]">Pay</span>
            </button>
          </div>
        </div>
      )}

      {/* VIEW 3: ACTIVE CHANNEL ORDERS QUEUE (Takeaway, UberEats, PickMe) */}
      {activeChannel !== 'DINE_IN' && channelView === 'ACTIVE_ORDERS' && (
        <div className="bg-[#141418] border border-[#24242E] rounded-2xl p-5 space-y-4">
          <div className="flex justify-between items-center pb-3 border-b border-[#24242E]">
            <div>
              <h3 className="font-bold text-base text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-orange-400" />
                <span>Active Unsettled {activeChannel} Orders</span>
              </h3>
              <p className="text-xs text-neutral-400">
                Orders waiting for customer payment or pickup. Settle when customer pays.
              </p>
            </div>
            <span className="text-xs font-bold px-3 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/30 rounded-full">
              {channelOrders.length} Pending Settlement
            </span>
          </div>

          {loadingChannelOrders ? (
            <div className="flex items-center justify-center p-12">
              <div className="w-8 h-8 border-3 border-[#FF6B00] border-t-transparent rounded-full animate-spin"></div>
            </div>
          ) : channelOrders.length === 0 ? (
            <div className="p-12 text-center text-neutral-500 space-y-2">
              <p className="text-sm font-bold text-neutral-400">No pending channel orders.</p>
              <p className="text-xs text-neutral-500">
                All takeaway and delivery orders are settled!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {channelOrders.map((ord) => (
                <div
                  key={ord._id}
                  className="bg-[#1C1C24] border border-[#2B2B38] hover:border-[#FF6B00]/60 rounded-xl p-4 flex flex-col justify-between space-y-3 shadow-md transition-all"
                >
                  <div className="flex justify-between items-start pb-2 border-b border-neutral-800">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider bg-orange-500 text-white px-2 py-0.5 rounded">
                        #{ord.orderNumber}
                      </span>
                      <p className="font-bold text-sm text-white mt-1">
                        {ord.tableNameSnapshot || ord.orderType}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded">
                      {ord.status}
                    </span>
                  </div>

                  <div className="space-y-1 max-h-32 overflow-y-auto text-xs pr-1">
                    {ord.items.map((it, i) => (
                      <div key={i} className="text-neutral-300">
                        <div className="flex justify-between">
                          <span>
                            {it.quantity}x {it.name}
                          </span>
                          <span className="font-semibold text-neutral-400">
                            Rs. {(it.price * it.quantity).toLocaleString()}
                          </span>
                        </div>
                        {it.specialInstructions && (
                          <div className="text-[10px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded inline-block mt-0.5 ml-2">
                            📝 {it.specialInstructions}
                          </div>
                        )}
                      </div>
                    ))}
                    {ord.specialInstructions && (
                      <div className="text-[11px] text-amber-300 italic bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 mt-1">
                        Note: {ord.specialInstructions}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-neutral-800 flex justify-between items-center">
                    <span className="text-base font-black text-[#FF6B00]">
                      Rs. {ord.total.toLocaleString()}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handlePromptCancelOrder(ord._id, ord.orderNumber, ord.orderType || activeChannel)}
                        className="px-3 py-2 bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 hover:text-rose-300 border border-rose-500/30 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all shadow-sm"
                        title={`Cancel Order #${ord.orderNumber}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openCheckout('CHANNEL_ORDER', ord)}
                        className="px-4 py-2 bg-gradient-to-r from-[#FF6B00] to-[#FF8A33] hover:from-[#E55A00] hover:to-[#FF6B00] text-white text-xs font-bold rounded-lg shadow flex items-center gap-1.5 transition-all"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>Settle & Print</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CHECKOUT & FAST SETTLEMENT MODAL (Responsive & Fits in Screen) */}
      {showCheckoutModal && (
        <div
          onClick={() => setShowCheckoutModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#17171C] border border-[#2B2B38] rounded-2xl w-full max-w-4xl lg:max-w-5xl p-4 sm:p-6 shadow-2xl overflow-y-auto max-h-[96vh] transition-all"
          >
            {/* Modal Header */}
            <div className="flex justify-between items-center pb-2.5 border-b border-[#2B2B38] mb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#FF6B00]" />
                <h3 className="font-bold text-base sm:text-lg text-white">Complete POS Sale & Print</h3>
              </div>
              <div className="flex items-center gap-2">
                {checkoutTarget === 'CHANNEL_ORDER' && selectedChannelOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      const ord = selectedChannelOrder;
                      setShowCheckoutModal(false);
                      handlePromptCancelOrder(ord._id, ord.orderNumber, ord.orderType || activeChannel);
                    }}
                    className="px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-all"
                    title={`Cancel Order #${selectedChannelOrder.orderNumber}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Cancel Order</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCheckoutModal(false)}
                  className="p-1 rounded-lg text-neutral-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Main Content Grid: 2 Columns on desktop/tablet, 1 Column on mobile */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6 items-start">
              {/* LEFT COLUMN: Bill Summary, Discount, Net Total, Payment Method */}
              <div className="space-y-3">
                {/* Special Notes & Extra Amounts (Shown ONLY if special notes are added in menu) */}
                {activeSpecialNotes.length > 0 && (
                  <div className="bg-[#141418] p-2.5 sm:p-3 rounded-xl border border-amber-500/30 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-amber-300 font-bold text-xs">
                        <FileText className="w-3.5 h-3.5 text-amber-400" />
                        <span>Special Notes Extra Charges</span>
                      </div>
                      <span className="text-[10px] text-neutral-400">Optional customization charge</span>
                    </div>

                    <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                      {activeSpecialNotes.map((sn) => (
                        <div
                          key={sn.id}
                          className="p-2 rounded-lg bg-[#1C1C24] border border-[#2B2B38] flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex-1 min-w-0 pr-1">
                            <span className="font-bold text-white block truncate">{sn.name}</span>
                            <span className="text-[11px] text-amber-300 font-medium italic block truncate">
                              * "{sn.note}"
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <span className="text-[11px] text-neutral-400 font-bold">Rs.</span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              placeholder="0"
                              value={noteAmounts[sn.id] || ''}
                              onWheel={(e) => e.target.blur()}
                              onChange={(e) => {
                                const val = e.target.value;
                                setNoteAmounts((prev) => ({
                                  ...prev,
                                  [sn.id]: val,
                                }));
                              }}
                              className="w-20 bg-[#141418] border border-[#2E2E3E] focus:border-amber-400 rounded-lg px-2 py-1 text-right text-xs font-bold text-white outline-none"
                            />
                            <div className="flex gap-1">
                              {[50, 100].map((amt) => (
                                <button
                                  key={amt}
                                  type="button"
                                  onClick={() => {
                                    setNoteAmounts((prev) => ({
                                      ...prev,
                                      [sn.id]: String(amt),
                                    }));
                                  }}
                                  className="px-1.5 py-1 bg-[#262634] hover:bg-[#343444] text-[10px] text-neutral-300 rounded font-bold transition-colors"
                                >
                                  +{amt}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {specialNotesExtraTotal > 0 && (
                      <div className="flex justify-between items-center text-[11px] text-amber-400 font-bold pt-1 border-t border-dashed border-amber-500/20">
                        <span>Total Notes Extra:</span>
                        <span>+ Rs. {specialNotesExtraTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Bill Summary */}
                <div className="bg-[#1C1C24] p-3 rounded-xl border border-[#2B2B38] space-y-2 text-xs">
                  <div className="flex justify-between items-center text-neutral-400">
                    <span className="font-medium">Items Subtotal:</span>
                    <span className="font-bold text-white text-sm">Rs. {checkoutBaseSubtotal.toLocaleString()}</span>
                  </div>

                  {specialNotesExtraTotal > 0 && (
                    <div className="flex justify-between items-center text-amber-400 font-medium">
                      <span>Special Notes Extra:</span>
                      <span className="font-bold">
                        + Rs. {specialNotesExtraTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}

                  {specialNotesExtraTotal > 0 && (
                    <div className="flex justify-between items-center text-neutral-300 font-medium pt-1 border-t border-[#2A2A38]">
                      <span>Adjusted Subtotal:</span>
                      <span className="font-bold text-white">Rs. {checkoutSubtotal.toLocaleString()}</span>
                    </div>
                  )}

                  {/* Optional Discount Section: Both Percentage (%) and Fixed Amount (Rs.) */}
                  <div className="bg-[#141418] p-2.5 sm:p-3 rounded-xl border border-[#2A2A38] space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-neutral-300 font-bold text-xs">
                        <Percent className="w-3.5 h-3.5 text-[#FF6B00]" />
                        <span>Discount (Percentage & Amount)</span>
                      </div>
                      {(Number(discount) > 0 || Number(discountPercent) > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDiscount(0);
                            setDiscountPercent('');
                          }}
                          className="text-[10px] text-red-400 hover:text-red-300 font-bold hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {/* Dual Inputs: Percentage (%) and Amount (Rs.) Side by Side */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">
                          Discount (%)
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            step="any"
                            placeholder="0"
                            value={discountPercent}
                            onWheel={(e) => e.target.blur()}
                            onChange={(e) => handleDiscountPercentChange(e.target.value, checkoutSubtotal)}
                            className="w-full bg-[#1C1C24] border border-[#2D2D3B] focus:border-[#FF6B00] rounded-lg pl-2 pr-6 py-1.5 text-right text-xs text-white outline-none font-bold"
                          />
                          <span className="absolute right-2 top-1.5 text-neutral-400 text-xs font-bold pointer-events-none">
                            %
                          </span>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase mb-1">
                          Discount (Rs.)
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            max={checkoutSubtotal}
                            step="any"
                            placeholder="0.00"
                            value={discount || ''}
                            onWheel={(e) => e.target.blur()}
                            onChange={(e) => handleDiscountAmountChange(e.target.value, checkoutSubtotal)}
                            className="w-full bg-[#1C1C24] border border-[#2D2D3B] focus:border-[#FF6B00] rounded-lg pl-7 pr-2 py-1.5 text-right text-xs text-white outline-none font-bold"
                          />
                          <span className="absolute left-2 top-1.5 text-neutral-400 text-xs font-bold pointer-events-none">
                            Rs.
                          </span>
                        </div>
                      </div>
                    </div>


                    {/* Applied Discount Breakdown */}
                    {Number(discount) > 0 && (
                      <div className="flex justify-between items-center text-[11px] text-emerald-400 font-medium pt-1 border-t border-dashed border-[#2A2A38]">
                        <span>Discount Applied:</span>
                        <span className="font-bold">
                          - Rs. {Number(discount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          {discountPercent ? ` (${Number(discountPercent) % 1 === 0 ? Number(discountPercent).toFixed(0) : Number(discountPercent).toFixed(1)}%)` : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Optional VAT (18%) Section */}
                  <div className="bg-[#141418] p-2 rounded-xl border border-[#2A2A38]">
                    <label className="flex items-center justify-between cursor-pointer select-none">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isVatEnabled}
                          onChange={(e) => setIsVatEnabled(e.target.checked)}
                          className="w-4 h-4 rounded text-[#FF6B00] bg-[#1C1C24] border-[#3A3A4A] focus:ring-0 cursor-pointer accent-[#FF6B00]"
                        />
                        <div>
                          <span className="text-xs font-bold text-white block">Add VAT (18%)</span>
                          <span className="text-[10px] text-neutral-400 block">Optional government tax</span>
                        </div>
                      </div>
                      {isVatEnabled && (
                        <span className="text-xs font-bold text-[#FF6B00]">
                          + Rs. {checkoutVatAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      )}
                    </label>
                  </div>

                  {isVatEnabled && checkoutVatAmount > 0 && (
                    <div className="flex justify-between items-center text-[11px] text-orange-400 font-medium pt-0.5">
                      <span>VAT (18% applied):</span>
                      <span className="font-bold">
                        + Rs. {checkoutVatAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-1.5 border-t border-neutral-800 text-sm font-black">
                    <span className="text-neutral-300 text-xs sm:text-sm">NET GRAND TOTAL:</span>
                    <span className="text-xl sm:text-2xl text-[#FF6B00] font-display">
                      Rs. {checkoutGrandTotal.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Payment Method Selection */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('CASH')}
                      className={`py-2 px-2 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                        paymentMethod === 'CASH'
                          ? 'bg-emerald-500 text-white border-emerald-400 shadow-md shadow-emerald-500/20'
                          : 'bg-[#1C1C24] border-[#2A2A38] text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Banknote className="w-4 h-4" />
                      CASH
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('CARD')}
                      className={`py-2 px-2 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                        paymentMethod === 'CARD'
                          ? 'bg-blue-600 text-white border-blue-400 shadow-md shadow-blue-500/20'
                          : 'bg-[#1C1C24] border-[#2A2A38] text-neutral-400 hover:text-white'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                      CARD
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('ONLINE')}
                      className={`py-2 px-2 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
                        paymentMethod === 'ONLINE'
                          ? 'bg-purple-600 text-white border-purple-400 shadow-md shadow-purple-500/20'
                          : 'bg-[#1C1C24] border-[#2A2A38] text-neutral-400 hover:text-white'
                      }`}
                    >
                      <Globe className="w-4 h-4" />
                      ONLINE
                    </button>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Amount Tendered, Balance & Numberpad (Always visible when paying) */}
              <div className="space-y-3">
                {paymentMethod === 'CASH' ? (
                  <>
                    {/* Amount Tendered & Balance Cards */}
                    <div className="grid grid-cols-2 gap-2.5 bg-[#141418] p-3 rounded-xl border border-[#2B2B38]">
                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1">
                          Amount Tendered (Rs.)
                        </label>
                        <input
                          type="number"
                          autoFocus
                          value={amountTendered}
                          onWheel={(e) => e.target.blur()}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => setAmountTendered(e.target.value)}
                          placeholder={`e.g. ${checkoutGrandTotal}`}
                          className="w-full bg-[#1C1C24] border border-[#2E2E3E] focus:border-[#FF6B00] rounded-xl px-3 py-2 text-base sm:text-lg font-black text-white outline-none text-right transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-neutral-400 uppercase tracking-wider mb-1">
                          Balance (Rs.)
                        </label>
                        <div
                          className={`w-full bg-[#1C1C24] border rounded-xl px-3 py-2 text-base sm:text-lg font-black text-right flex items-center justify-end ${
                            !isTenderedEntered || checkoutBalance >= 0
                              ? 'border-[#2E2E3E] text-emerald-400'
                              : 'border-red-500/50 text-red-400'
                          }`}
                        >
                          {!isTenderedEntered
                            ? 'Rs. 0'
                            : checkoutBalance >= 0
                            ? `Rs. ${checkoutBalance.toLocaleString()}`
                            : `- Rs. ${Math.abs(checkoutBalance).toLocaleString()} (Due)`}
                        </div>
                      </div>
                    </div>

                    {/* Touch & Click Numberpad Container */}
                    <div className="bg-[#141418] p-3 rounded-xl border border-[#2B2B38] space-y-2">
                      {/* Top Quick Cash Denominations */}
                      <div className="grid grid-cols-4 gap-1.5 text-xs font-bold">
                        <button
                          type="button"
                          onClick={() => handleNumpadPress('EXACT')}
                          className="py-2 bg-[#252534] hover:bg-[#323244] active:scale-95 rounded-xl text-emerald-400 border border-emerald-500/30 font-black text-xs transition-all shadow-sm"
                        >
                          Exact ({checkoutGrandTotal})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNumpadPress(500)}
                          className="py-2 bg-[#20202C] hover:bg-[#2C2C3C] active:scale-95 rounded-xl text-white border border-[#2F2F40] font-bold text-xs transition-all"
                        >
                          +500
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNumpadPress(1000)}
                          className="py-2 bg-[#20202C] hover:bg-[#2C2C3C] active:scale-95 rounded-xl text-white border border-[#2F2F40] font-bold text-xs transition-all"
                        >
                          +1000
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNumpadPress(5000)}
                          className="py-2 bg-[#20202C] hover:bg-[#2C2C3C] active:scale-95 rounded-xl text-white border border-[#2F2F40] font-bold text-xs transition-all"
                        >
                          +5000
                        </button>
                      </div>

                      {/* Main Keypad Numeric Grid (1-9, C, 0, Back) */}
                      <div className="grid grid-cols-3 gap-1.5 text-base font-bold text-white">
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => handleNumpadPress(num)}
                            className="py-2.5 sm:py-3 bg-[#1C1C24] hover:bg-[#2A2A38] active:bg-[#FF6B00] active:text-white rounded-xl shadow-sm border border-[#2D2D3E] text-base sm:text-lg font-black transition-all active:scale-95 select-none"
                          >
                            {num}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => handleNumpadPress('CLEAR')}
                          className="py-2.5 sm:py-3 bg-rose-500/15 hover:bg-rose-500/25 active:scale-95 text-rose-400 rounded-xl border border-rose-500/30 text-xs sm:text-sm font-black transition-all select-none"
                        >
                          CLEAR
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNumpadPress(0)}
                          className="py-2.5 sm:py-3 bg-[#1C1C24] hover:bg-[#2A2A38] active:bg-[#FF6B00] active:text-white rounded-xl shadow-sm border border-[#2D2D3E] text-base sm:text-lg font-black transition-all active:scale-95 select-none"
                        >
                          0
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNumpadPress('BACK')}
                          className="py-2.5 sm:py-3 bg-[#22222E] hover:bg-[#2E2E3E] active:scale-95 text-neutral-300 rounded-xl border border-[#323244] flex items-center justify-center transition-all select-none"
                        >
                          <Delete className="w-5 h-5 text-neutral-300" />
                        </button>
                      </div>

                      {/* Additional Keypad Row (00, dot, Exact) */}
                      <div className="grid grid-cols-3 gap-1.5 text-sm font-bold text-white">
                        <button
                          type="button"
                          onClick={() => handleNumpadPress('00')}
                          className="py-2 bg-[#1C1C24] hover:bg-[#2A2A38] active:scale-95 text-neutral-300 rounded-xl border border-[#2D2D3E] font-bold text-sm transition-all select-none"
                        >
                          00
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNumpadPress('.')}
                          className="py-2 bg-[#1C1C24] hover:bg-[#2A2A38] active:scale-95 text-neutral-300 rounded-xl border border-[#2D2D3E] font-bold text-base transition-all select-none"
                        >
                          .
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNumpadPress('EXACT')}
                          className="py-2 bg-emerald-500/15 hover:bg-emerald-500/25 active:scale-95 text-emerald-400 rounded-xl border border-emerald-500/30 font-black text-xs uppercase tracking-wider transition-all select-none"
                        >
                          Exact Bill
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  /* When Card or Online */
                  <div className="bg-[#141418] p-5 rounded-2xl border border-[#2B2B38] space-y-4 text-center h-full flex flex-col justify-center items-center">
                    <div className="w-16 h-16 rounded-2xl bg-[#1C1C24] border border-[#2E2E3E] flex items-center justify-center text-3xl">
                      {paymentMethod === 'CARD' ? (
                        <CreditCard className="w-8 h-8 text-blue-400" />
                      ) : (
                        <Globe className="w-8 h-8 text-purple-400" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-black text-base text-white">
                        {paymentMethod === 'CARD' ? 'Credit / Debit Card' : 'Online / QR Payment'}
                      </h4>
                      <p className="text-xs text-neutral-400 max-w-xs">
                        No cash calculation or change required. Amount will be settled automatically.
                      </p>
                    </div>

                    <div className="bg-[#1C1C24] p-3.5 rounded-xl border border-[#2E2E3E] w-full max-w-xs">
                      <span className="text-[11px] font-bold text-neutral-400 uppercase tracking-wider block">
                        Net Amount to Charge:
                      </span>
                      <span className="text-2xl font-black text-[#FF6B00] font-display block mt-1">
                        Rs. {checkoutGrandTotal.toLocaleString()}
                      </span>
                    </div>

                    <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{isDsuper && !dsuperPrintEnabled ? 'Ready to confirm payment' : 'Ready to confirm & print customer receipt'}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Confirm & Print Receipt Button (Full width at bottom) */}
            <div className="pt-2.5">
              <button
                type="button"
                onClick={handleCompletePayment}
                disabled={submittingAction}
                className="w-full bg-gradient-to-r from-[#FF6B00] to-[#FF8A33] hover:from-[#E55A00] hover:to-[#FF6B00] text-white py-2.5 sm:py-3 px-4 rounded-xl font-black text-sm uppercase tracking-wider shadow-lg shadow-orange-500/30 flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-50"
              >
                {submittingAction ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <>
                    <Receipt className="w-5 h-5" />
                    <span>{isDsuper && !dsuperPrintEnabled ? 'Confirm Payment' : 'Confirm Payment & Print Receipt'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Quick Note Modal: For editing existing cart item note */}
      {editingCartItem && (
        <QuickNoteModal
          isOpen={Boolean(editingCartItem)}
          item={editingCartItem}
          initialNote={editingCartItem?.specialInstructions || ''}
          title={`Special Note: ${editingCartItem?.name}`}
          onClose={() => setEditingCartItem(null)}
          onSkip={() => handleSaveCartItemNote('')}
          onSave={(note) => handleSaveCartItemNote(note)}
        />
      )}
    
      {/* Super Admin QR Code Cancellation Modal for Takeaway Orders */}
      {takeawayQRModalOrder && (
        <TakeawayCancelQRModal
          isOpen={Boolean(takeawayQRModalOrder)}
          order={takeawayQRModalOrder}
          onClose={() => setTakeawayQRModalOrder(null)}
          onCancelled={(cancelledId) => {
            const num = takeawayQRModalOrder?.orderNumber;
            setChannelOrders((prev) =>
              (prev || []).filter(
                (o) =>
                  String(o._id) !== String(cancelledId) &&
                  String(o.orderNumber) !== String(cancelledId) &&
                  String(o.orderNumber) !== String(num)
              )
            );
            setTableOrdersData((prev) => {
              if (!prev) return prev;
              const orders = (prev.orders || []).filter(
                (o) =>
                  String(o._id) !== String(cancelledId) &&
                  String(o.orderNumber) !== String(cancelledId) &&
                  String(o.orderNumber) !== String(num)
              );
              return { ...prev, orders };
            });
            if (editingOrder && (String(editingOrder._id) === String(cancelledId) || String(editingOrder.orderNumber) === String(num))) {
              setEditingOrder(null);
              setEditingOrderItems([]);
            }
            setTakeawayQRModalOrder(null);
            fetchChannelOrders();
            fetchTables();
          }}
        />
      )}
</div>
  );
};

export default AdminPOS;
