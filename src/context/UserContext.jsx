import { createContext, useContext, useState, useEffect } from "react";
import { ApiError } from "../lib/apiClient";

const UserContext = createContext();

export const UserProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [membershipRole, setMembershipRole] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [token, setToken] = useState(localStorage.getItem("token"));
  const [salons, setSalons] = useState([]);
  const [salonsLoaded, setSalonsLoaded] = useState(false);
  const [activeSalonId, _setActiveSalonId] = useState(() => {
    const v = localStorage.getItem('activeSalonId');
    return v ? Number(v) : null;
  });

  const setActiveSalonId = (id) => {
    const val = id ? Number(id) : null;
    _setActiveSalonId(val);
    if (val) localStorage.setItem('activeSalonId', String(val));
    else localStorage.removeItem('activeSalonId');
  };
  const [loading, setLoading] = useState(true);

  const BASE_URL = import.meta.env.VITE_API_URL || "/api";

async function tryLogin(baseUrl, credentials) {
  const candidates = [
    `${baseUrl}/auth/login`,
    `${baseUrl}/login`,
    // common Laravel patterns
    `${baseUrl}/auth/token`,
  ];

  let lastError = null;

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        body: JSON.stringify(credentials),
      });

      if (res.ok) {
        const data = await res.json();
        return { ok: true, data, url };
      }

      // If endpoint exists but returns validation/auth error, stop here (don't try others)
      if (![404, 405].includes(res.status)) {
        const errText = await res.text();
        return { ok: false, status: res.status, body: errText, url };
      }

      lastError = { status: res.status, url };
    } catch (e) {
      lastError = { error: String(e), url };
    }
  }

  return { ok: false, status: lastError?.status ?? 0, body: JSON.stringify(lastError ?? {}), url: lastError?.url };
}


  const login = async (email, password) => {
    try {
      const response = await fetch(`${BASE_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        setToken(data.token);
        const payload = data.data ?? data;
        const u = payload.user ?? payload.data?.user ?? data.user;
        if (u) setUser(u);

        localStorage.setItem("token", data.token);
        localStorage.setItem("user", JSON.stringify(data.user));
        
        await fetchUserProfile(data.token);
        await fetchSalons(data.token);
        
        return { success: true, data };
      } else {
        return { success: false, message: data.message || "Login failed" };
      }
    } catch (error) {
      console.error("Login error:", error);
      return { success: false, message: "Network error. Please try again." };
    }
  };

  const fetchUserProfile = async (authToken = token) => {
    if (!authToken) {
      setSalonsLoaded(true);
      return;
    }
    
    try {
      const response = await fetch(`${BASE_URL}/me`, {
        headers: {
          "Authorization": `Bearer ${authToken}`,
          "Accept": "application/json",
        },
      });
      
      if (response.ok) {
        const data = await response.json();
        const payload = data.data ?? data;
        const u = payload.user ?? payload.data?.user ?? data.user;
        if (u) setUser(u);

        // Set membership role and tenant from API response
        if (payload.membership?.role) {
          setMembershipRole(payload.membership.role);
        }
        if (payload.tenant) {
          setTenant(payload.tenant);
        }
        
        if (data.salons && Array.isArray(data.salons)) {
          const formattedSalons = data.salons.map(item => ({
            ...item.salon,
            role: item.role,
            pivotId: item.id
          }));
          
          setSalons(formattedSalons);
          
          if (formattedSalons.length > 0) {
            setActiveSalonId(prev => {
              const exists = formattedSalons.find(s => s.id === prev);
              return exists ? prev : formattedSalons[0].id;
            });
          }
          setSalonsLoaded(true);
        }
      }
    } catch (error) {
      console.error("Error fetching user profile:", error);
      setSalonsLoaded(true);
    }
  };

const fetchSalons = async (authToken = token) => {
  if (!authToken) {
    setSalonsLoaded(true);
    return;
  }

  try {
    const response = await fetch(`${BASE_URL}/me/salons`, {
      headers: {
        "Authorization": `Bearer ${authToken}`,
        "Accept": "application/json",
      },
    });

    if (response.ok) {
      const data = await response.json();
      const payload = data.data ?? data;
      const list = payload.salons ?? [];
      setSalons(list);

      // Set membership role from API response
      if (payload.role) {
        setMembershipRole(payload.role);
      }

      if (list.length > 0) {
        setActiveSalonId((prev) => {
          const exists = list.find((s) => s.id === prev);
          return exists ? prev : list[0].id;
        });
      }
    }
    setSalonsLoaded(true);
  } catch (error) {
    console.error("Error fetching salons:", error);
    setSalonsLoaded(true);
  }
};

  const addSalon = async () => {
    return { success: false, message: 'Salon creation is done via onboarding/superadmin in this backend.' };
  };


const requireSalon = () => {
  return Boolean(activeSalonId);
};

  const logout = () => {
    setToken(null);
    setUser(null);
    setMembershipRole(null);
    setTenant(null);
    setSalons([]);
    setSalonsLoaded(false);
    setActiveSalonId(null);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  };

  const apiCall = async (endpoint, optionsOrMethod = "GET", bodyOrNull = null, customHeaders = {}) => {
    // Handle both old signature (endpoint, method, body, headers) and new signature (endpoint, options)
    let method = "GET";
    let body = null;
    let signal = null;
    let headers = {
      "Content-Type": "application/json",
      "Accept": "application/json",
      ...customHeaders
    };

    // Check if second parameter is an options object
    if (typeof optionsOrMethod === "object" && optionsOrMethod !== null && !Array.isArray(optionsOrMethod)) {
      // New signature: (endpoint, { method, body, signal, ... })
      method = optionsOrMethod.method || "GET";
      body = optionsOrMethod.body || null;
      signal = optionsOrMethod.signal || null;
      if (optionsOrMethod.headers) {
        headers = { ...headers, ...optionsOrMethod.headers };
      }
    } else {
      // Old signature: (endpoint, method, body, headers)
      method = optionsOrMethod || "GET";
      body = bodyOrNull;
      if (customHeaders && typeof customHeaders === "object") {
        headers = { ...headers, ...customHeaders };
      }
    }
    
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const noSalonHeader = endpoint.startsWith('me') || endpoint.startsWith('/me') || endpoint.startsWith('tenant/') || endpoint.startsWith('/tenant/') || endpoint.startsWith('auth/') || endpoint.startsWith('/auth/');
    if (!noSalonHeader && activeSalonId) {
      headers['X-Salon-Id'] = String(activeSalonId);
    }

    const config = {
      method,
      headers,
    };

    if (signal) {
      config.signal = signal;
    }

    if (body) {
      config.body = JSON.stringify(body);
    }

    try {
      const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
      const response = await fetch(`${BASE_URL}${cleanEndpoint}`, config);
      
      if (response.status === 409) {
        const bodyText = await response.text();
        let msg = 'Time conflict: slot is no longer available.';
        try {
          const j = JSON.parse(bodyText);
          msg = j?.message || j?.error || msg;
        } catch {
          msg = bodyText || msg;
        }
        throw new Error(msg);
      }

      if (response.status === 401) {
        logout();
        return { ok: false, status: 401, message: "Unauthorized" };
      }

      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        // If JSON parsing fails, data remains null
      }

      if (!response.ok) {
        const msg = data?.message || data?.error || text || response.statusText || "Request failed";
        const errors = data?.errors || null;
        
        // Log 500 errors for debugging
        if (response.status === 500) {
          console.error(`[500 Error] ${cleanEndpoint}:`, {
            message: msg,
            errors: errors,
            raw: data ?? text,
            status: response.status
          });
        }
        
        throw new ApiError(msg, { status: response.status, errors, raw: data ?? text });
      }

      // Return the data structure that the code expects
      // Backend typically returns { data: ... }, so we return that structure
      return data?.data ?? data;
    } catch (error) {
      // Ignore AbortError (expected when component unmounts or request is cancelled)
      if (error.name === 'AbortError' || error.message?.includes('aborted')) {
        return { aborted: true };
      }
      // Re-throw ApiError
      if (error instanceof ApiError) {
        throw error;
      }
      // Wrap other errors in ApiError
      throw new ApiError(error.message || "Request failed", { status: error.status || 500 });
    }
  };

  useEffect(() => {
    const initializeUser = async () => {
      const storedUser = localStorage.getItem("user");
      const storedToken = localStorage.getItem("token");
      
      if (storedUser && storedToken) {
        try {
          setUser(JSON.parse(storedUser));
          setToken(storedToken);
          await fetchUserProfile(storedToken);
          await fetchSalons(storedToken);
        } catch (e) {
          logout();
        }
      } else {
        // No stored token, mark salons as loaded (empty state)
        setSalonsLoaded(true);
      }
      setLoading(false);
    };

    initializeUser();
  }, []);

  return (
    <UserContext.Provider value={{ 
      user, 
      token, 
      salons,
      loading,
      activeSalonId,
      setActiveSalonId,
      addSalon,
      login, 
      logout, 
      apiCall, 
      isAuthenticated: !!token 
    ,
    salonsLoaded,
    requireSalon,
    membershipRole,
    tenant}}>
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
};