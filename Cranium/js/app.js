document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const themeToggle = document.getElementById('theme-toggle');
    const htmlElement = document.documentElement;
    const rightPanelToggle = document.getElementById('toggle-right-panel');
    const rightPanel = document.getElementById('sidebar-right');
    const tabBar = document.getElementById('tab-bar');
    const contentArea = document.getElementById('content-area');
    const mainLibraryGrid = document.getElementById('main-library-grid');
    const contextualSection = document.getElementById('contextual-section');
    const contextualGrid = document.getElementById('contextual-grid');
    const subscriptionsToggle = document.getElementById('subscriptions-toggle');
    const subscriptionsContent = document.getElementById('subscriptions-content');

    // State
    let openTabs = ['home']; // IDs of open tabs
    let activeTabId = 'home';
    let isDarkMode = true;

    // --- Initialization ---
    initLibrary();
    initTheme();

    // --- Event Listeners ---
    
    // Theme Toggle
    themeToggle.addEventListener('click', () => {
        isDarkMode = !isDarkMode;
        htmlElement.setAttribute('data-theme', isDarkMode ? 'dark' : 'light');
        themeToggle.querySelector('.theme-text').textContent = isDarkMode ? 'Light Mode' : 'Dark Mode';
        themeToggle.querySelector('.theme-icon').textContent = isDarkMode ? '☀' : '☾';
    });

    // Right Panel Toggle
    rightPanelToggle.addEventListener('click', () => {
        rightPanel.classList.toggle('collapsed');
    });

    // Subscriptions Widget Toggle
    subscriptionsToggle.addEventListener('click', () => {
        const isCollapsed = subscriptionsToggle.classList.contains('collapsed');
        
        if (isCollapsed) {
            subscriptionsToggle.classList.remove('collapsed');
            subscriptionsContent.classList.remove('hidden');
            subscriptionsToggle.querySelector('.toggle-icon').textContent = '-';
        } else {
            subscriptionsToggle.classList.add('collapsed');
            subscriptionsContent.classList.add('hidden');
            subscriptionsToggle.querySelector('.toggle-icon').textContent = '+';
        }
    });

    // Tab Bar Clicks
    tabBar.addEventListener('click', (e) => {
        const tabCloseBtn = e.target.closest('.tab-close');
        const tabBtn = e.target.closest('.tab');

        if (tabCloseBtn) {
            e.stopPropagation();
            const tabId = tabBtn.dataset.tabId;
            closeTab(tabId);
        } else if (tabBtn) {
            const tabId = tabBtn.dataset.tabId;
            switchTab(tabId);
        }
    });

    // Library Book Clicks
    mainLibraryGrid.addEventListener('click', (e) => {
        const tile = e.target.closest('.book-tile');
        if (tile) {
            const bookId = tile.dataset.bookId;
            openBook(bookId);
        }
    });

    // --- Core Logic ---

    function initTheme() {
        const storedTheme = localStorage.getItem('cranium-theme');
        if (storedTheme) {
            isDarkMode = storedTheme === 'dark';
            htmlElement.setAttribute('data-theme', storedTheme);
            themeToggle.querySelector('.theme-text').textContent = isDarkMode ? 'Light Mode' : 'Dark Mode';
            themeToggle.querySelector('.theme-icon').textContent = isDarkMode ? '☀' : '☾';
        }
    }

    function initLibrary() {
        if (!mainLibraryGrid || typeof LIBRARY_DATA === 'undefined') return;
        LIBRARY_DATA.forEach(book => {
            const tile = createBookTile(book);
            mainLibraryGrid.appendChild(tile);
        });
    }

    function createBookTile(book) {
        const tile = document.createElement('div');
        tile.className = 'book-tile';
        tile.dataset.bookId = book.id;

        // Generate tags HTML
        const tagsHtml = book.tags.map(tag => 
            `<span class="tag tag-${tag}">${tag}</span>`
        ).join('');

        // Generate shapes HTML
        const shapesHtml = book.coverShapes ? book.coverShapes.map(shape => {
            let style = `top: ${shape.top}; left: ${shape.left};`;
            if (shape.color) {
                if (shape.type === 'triangle') {
                    style += ` border-bottom-color: ${shape.color};`;
                } else {
                    style += ` background-color: ${shape.color};`;
                }
            }
            if (shape.width) style += ` width: ${shape.width};`;
            if (shape.height) style += ` height: ${shape.height};`;
            if (shape.size) style += ` width: ${shape.size}; height: ${shape.size};`;
            
            return `<div class="shape shape-${shape.type}" style="${style}"></div>`;
        }).join('') : '';

        tile.innerHTML = `
            <div class="book-cover">
                ${shapesHtml}
            </div>
            <div class="book-info">
                <div class="book-title" title="${book.title}">${book.title}</div>
                <div class="book-author">${book.author}</div>
                <div class="book-tags">${tagsHtml}</div>
            </div>
        `;

        return tile;
    }

    function openBook(bookId) {
        if (!openTabs.includes(bookId)) {
            const book = LIBRARY_DATA.find(b => b.id === bookId);
            if (!book) return;

            // Create Tab
            const tab = document.createElement('button');
            tab.className = 'tab';
            tab.dataset.tabId = bookId;
            tab.innerHTML = `
                <span class="tab-title" title="${book.title}">${book.title}</span>
                <span class="tab-close">×</span>
            `;
            tabBar.appendChild(tab);

            // Create Content View
            const view = document.createElement('div');
            view.className = 'view-container reader-view';
            view.id = `view-${bookId}`;
            view.innerHTML = book.content;
            contentArea.appendChild(view);

            openTabs.push(bookId);
        }
        
        switchTab(bookId);
    }

    function switchTab(tabId) {
        // Update Tabs UI
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        const activeTab = document.querySelector(`.tab[data-tab-id="${tabId}"]`);
        if (activeTab) activeTab.classList.add('active');

        // Update Content Views
        document.querySelectorAll('.view-container').forEach(v => v.classList.remove('active'));
        const activeView = document.getElementById(`view-${tabId}`);
        if (activeView) activeView.classList.add('active');

        // Ensure Home view tiles lose active state
        document.querySelectorAll('.book-tile').forEach(t => t.classList.remove('active'));

        activeTabId = tabId;

        // Update Right Panel Context
        updateContextualPanel(tabId);
    }

    function closeTab(tabId) {
        if (tabId === 'home') return; // Cannot close home

        const tabIndex = openTabs.indexOf(tabId);
        if (tabIndex > -1) {
            openTabs.splice(tabIndex, 1);
        }

        // Remove DOM Elements
        const tabBtn = document.querySelector(`.tab[data-tab-id="${tabId}"]`);
        const viewContainer = document.getElementById(`view-${tabId}`);
        
        if (tabBtn) tabBtn.remove();
        if (viewContainer) viewContainer.remove();

        // Switch back to an adjacent tab or home
        if (activeTabId === tabId) {
            const newActiveId = openTabs[Math.max(0, tabIndex - 1)];
            switchTab(newActiveId);
        }
    }

    function updateContextualPanel(tabId) {
        const emptyState = contextualSection.querySelector('.contextual-empty');
        
        if (tabId === 'home') {
            emptyState.style.display = 'block';
            contextualGrid.classList.add('hidden');
            contextualGrid.innerHTML = '';
        } else {
            const book = LIBRARY_DATA.find(b => b.id === tabId);
            
            // Mark tile active in Home view
            const homeTile = document.querySelector(`.book-tile[data-book-id="${tabId}"]`);
            if (homeTile) homeTile.classList.add('active');

            emptyState.style.display = 'none';
            contextualGrid.classList.remove('hidden');
            
            // Populate related
            if (book && book.related) {
                contextualGrid.innerHTML = book.related.map(item => `
                    <div class="book-tile" style="height: 200px; cursor: default;">
                        <div class="book-cover">
                            <!-- Minimal generic shapes for related -->
                            <div class="shape shape-rect" style="background-color: var(--bg-active); width: 40px; height: 40px; border-radius: 4px;"></div>
                        </div>
                        <div class="book-info">
                            <div class="book-title">${item.title}</div>
                            <div class="book-author">${item.author}</div>
                        </div>
                    </div>
                `).join('');
            } else {
                contextualGrid.innerHTML = '<div class="contextual-empty">No context available.</div>';
            }
        }
    }

});
