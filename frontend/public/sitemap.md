# MandiSaathi Agent & WebCmd Sitemap

This site exposes deterministic deep-link URLs, semantic `data-testid` attributes, accessible `role` / `aria-label` landmarks, browser-native WebMCP tools (`navigator.modelContext` + declarative `<form toolname="...">`), and a global inspection bridge (`window.__WEBCMD__`) on **every page**.

## Global Shell & Navigation

- **Header Navigation**: `[data-testid="nav-home"]`, `[data-testid="nav-prices"]`, `[data-testid="nav-compare"]`, `[data-testid="nav-crops"]`, `[data-testid="nav-more"]`
- **Quick Command Palette (`Ctrl+K` / `Cmd+K`)**: `[data-testid="open-command-palette"]`
- **Accessibility & Preferences**: `[data-testid="toggle-font-size"]`, `[data-testid="toggle-theme"]`, `[data-testid="language-menu-trigger"]`, `[data-testid="language-option-<code>"]`
- **WebMCP Global Tools**: `navigate_to_page`, `set_language`, `set_theme`, `toggle_font_size`, `open_command_palette`, `get_page_context`

---

## Pages & Workflows

### 1. Voice Studio & Market Pulse (`/`, `/assistant`, `/voice`)
- **URL Parameters**: `?q=<queryText>&state=<StateName>&mandiSearch=<searchTerm>`
- **Primary Key Controls**:
  - Query form: `[data-testid="home-query-form"]` (`toolname="ask_mandisaathi"`)
  - Query text input: `[data-testid="home-query-input"]`
  - Submit query button: `[data-testid="home-query-submit"]`
  - Voice mic toggle: `[data-testid="home-mic-button"]`
  - Monitored mandis search: `[data-testid="home-mandi-search"]`
  - Monitored mandis state filter chips: `[data-testid="home-mandi-state-<STATE>"]`
  - Monitored mandi row button: `[data-testid="home-mandi-row-<CODE>"]`
  - Show all mandis toggle: `[data-testid="home-mandi-toggle-all"]`
- **WebMCP Page Tools**: `ask_mandisaathi_query`, `filter_monitored_mandis`, `inspect_mandi_rates`

### 2. APMC Price Intelligence (`/prices`)
- **URL Parameters**: `?commodity=<CODE>&mandi=<CODE>&state=<State>&district=<District>&variety=<Variety>&provenance=<Type>&search=<text>&page=<n>`
- **Primary Key Controls**:
  - Search input: `[data-testid="prices-search-input"]`
  - Commodity selector: `[data-testid="prices-commodity-select"]`
  - State selector: `[data-testid="prices-state-select"]`
  - District selector: `[data-testid="prices-district-select"]`
  - Mandi selector: `[data-testid="prices-mandi-select"]`
  - Variety selector: `[data-testid="prices-variety-select"]`
  - Reset filters: `[data-testid="prices-reset-button"]`
  - Sync live Agmarknet rates: `[data-testid="prices-sync-button"]`
  - Price table container: `[data-testid="prices-table"]`
- **WebMCP Page Tools**: `filter_apmc_prices`, `reset_price_filters`, `sync_agmarknet_prices`, `get_visible_prices`

### 3. Mandi Comparison & Freight Parity (`/compare`)
- **URL Parameters**: `?commodity=<CODE>&mandis=<CODE1>,<CODE2>&variety=<Variety>&freight=<Number>`
- **Primary Key Controls**:
  - Commodity select: `[data-testid="compare-commodity-select"]`
  - Variety select: `[data-testid="compare-variety-select"]`
  - Mandi search input: `[data-testid="compare-mandi-search"]`
  - Active reporting toggle: `[data-testid="compare-active-only-toggle"]`
  - Mandi toggle button: `[data-testid="compare-mandi-option-<CODE>"]`
  - Transport freight rate input: `[data-testid="compare-freight-input"]`
- **WebMCP Page Tools**: `compare_mandi_prices`, `set_transport_rate`, `get_comparison_analytics`

### 4. All-India Crop Encyclopedia (`/crops`)
- **URL Parameters**: `?crop=<id>&season=<Kharif|Rabi|Zaid|Perennial|ALL>&category=<Category|ALL>&search=<text>`
- **Primary Key Controls**:
  - Crop search input: `[data-testid="crops-search-input"]`
  - Season filter button: `[data-testid="crops-season-<SEASON>"]`
  - Category filter button: `[data-testid="crops-category-<CATEGORY>"]`
  - Crop card button: `[data-testid="crop-card-<ID>"]`
  - Reset filters: `[data-testid="crops-reset-button"]`
- **WebMCP Page Tools**: `search_crops`, `open_crop_dossier`, `close_crop_dossier`

### 5. Government Welfare Schemes (`/schemes` or `/more?tab=schemes`)
- **URL Parameters**: `?category=<CODE>&search=<text>` (or `/more?tab=schemes&category=<CODE>&search=<text>`)
- **Primary Key Controls**:
  - Scheme search input: `[data-testid="schemes-search-input"]`
  - Category button: `[data-testid="schemes-category-<CODE>"]`
  - Reset filters: `[data-testid="schemes-reset-button"]`
  - Scheme item: `[data-testid="scheme-card-<CODE>"]`
- **WebMCP Page Tools**: `search_government_schemes`, `list_visible_schemes`

### 6. APMC Grievance & Complaint Desk (`/complaints` or `/more?tab=complaints`)
- **Primary Key Controls**:
  - Complaint intake form: `[data-testid="complaint-form"]` (`toolname="prepare_mandi_complaint_form"`)
  - Complaint review confirm button: `[data-testid="complaint-confirm-submit"]`
  - Tracking lookup form: `[data-testid="complaint-track-form"]` (`toolname="track_mandi_complaint"`)
  - Reference input: `[data-testid="complaint-track-ref"]`
  - Token input: `[data-testid="complaint-track-token"]`
  - Track submit button: `[data-testid="complaint-track-submit"]`
- **WebMCP Page Tools**: `prepare_mandi_complaint`, `track_mandi_complaint`

### 7. Language, Contrast & Settings (`/settings` or `/more?tab=settings`)
- **Primary Key Controls**:
  - Language search input: `[data-testid="settings-language-search"]`
  - Language selector button: `[data-testid="settings-language-<CODE>"]`
  - Clear offline cache button: `[data-testid="settings-clear-cache"]`
- **WebMCP Page Tools**: `change_display_language`, `change_theme_mode`, `change_font_scale`, `clear_offline_storage`

### 8. Farmer Service Hub (`/more`, `/more?tab=offline`, `/more?tab=about`)
- **Primary Key Controls**:
  - Service cards: `[data-testid="more-card-schemes"]`, `[data-testid="more-card-complaints"]`, `[data-testid="more-card-settings"]`, `[data-testid="more-card-offline"]`, `[data-testid="more-card-about"]`
  - Back button: `[data-testid="more-back-button"]`
  - Offline cache clear button: `[data-testid="more-offline-clear"]`
- **WebMCP Page Tools**: `open_service_tab`, `clear_offline_storage`
