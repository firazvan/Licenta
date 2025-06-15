document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const sidebarLinks = document.querySelectorAll('.sidebar-link');
    const dashboardSections = document.querySelectorAll('.dashboard-section');
    const notificationDiv = document.getElementById('notification');
    const fieldsCountElement = document.getElementById('fields-count');
    const todayReservationsElement = document.getElementById('today-reservations');
    const todayAvailableElement = document.getElementById('today-available');
    const reservationsBody = document.getElementById('reservations-body');
    const fieldsGrid = document.getElementById('fields-grid');
    const searchBtn = document.getElementById('search-btn');
    const reservationSearch = document.getElementById('reservation-search');
    const checkTodayBtn = document.getElementById('check-today-btn');
    const userWelcome = document.getElementById('user-welcome');
    const myReservationsTable = document.getElementById('my-reservations').querySelector('tbody');
    
    // Get today's date
    const today = new Date().toISOString().split('T')[0];
    
    // Initialize dashboard
    loadDashboardData();
    
    // Load user data
    const userData = JSON.parse(localStorage.getItem('user'));
    
    if (userData) {
        userWelcome.innerHTML = `
            <h3>Salut, ${userData.name}!</h3>
            <p>Email: ${userData.email}</p>
        `;
        
        // Load user's reservations with refresh button
        loadUserReservations();
        
        // Add refresh button
        const refreshButton = document.createElement('button');
        refreshButton.innerHTML = '<i class="fas fa-sync-alt"></i> Reîmprospătare rezervări';
        refreshButton.className = 'action-button refresh-button';
        refreshButton.addEventListener('click', () => {
            loadUserReservations(true);
        });
        
        // Add the button after the reservations table
        const reservationsTable = document.getElementById('my-reservations');
        if (reservationsTable && reservationsTable.parentNode) {
            reservationsTable.parentNode.insertBefore(refreshButton, reservationsTable.nextSibling);
        }
    } else {
        // No user data, redirect to login
        window.location.href = '/login';
    }
    
    // Tab navigation
    sidebarLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            
            // Update active link
            sidebarLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');
            
            // Show selected section
            const targetSection = link.getAttribute('data-section');
            dashboardSections.forEach(section => {
                section.classList.remove('active');
                if (section.id === targetSection) {
                    section.classList.add('active');
                }
            });
        });
    });
    
    // Load dashboard data
    async function loadDashboardData() {
        await Promise.all([
            loadFields(),
            loadOverviewStats(),
            loadReservations(),
            initializeCharts()
        ]);
    }
    
    // Load fields data
    async function loadFields() {
        try {
            const response = await fetch('http://localhost:3000/api/fields');
            const fields = await response.json();
            
            // Update fields count
            fieldsCountElement.textContent = fields.length;
            
            // Populate fields grid
            fieldsGrid.innerHTML = '';
            fields.forEach(field => {
                const fieldCard = document.createElement('div');
                fieldCard.className = 'field-card';
                fieldCard.innerHTML = `
                    <div class="field-image">
                        <i class="fas fa-futbol fa-4x"></i>
                    </div>
                    <div class="field-details">
                        <h3>${field.name}</h3>
                        <p>${field.description}</p>
                        <p class="field-price">${field.hourly_rate} lei/oră</p>
                    </div>
                    <div class="field-actions">
                        <button class="field-btn check-btn" data-field-id="${field.id}">
                            Verifică Disponibilitatea
                        </button>
                        <button class="field-btn reserve-btn" data-field-id="${field.id}">
                            Rezervă Acum
                        </button>
                    </div>
                `;
                fieldsGrid.appendChild(fieldCard);
            });
            
            // Add event listeners to field buttons
            document.querySelectorAll('.check-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    window.location.href = `index.html?field=${btn.getAttribute('data-field-id')}&check=true`;
                });
            });
            
            document.querySelectorAll('.reserve-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    window.location.href = `index.html?field=${btn.getAttribute('data-field-id')}`;
                });
            });
            
        } catch (error) {
            showNotification('Eroare la încărcarea terenurilor', true);
        }
    }
    
    // Load overview statistics
    async function loadOverviewStats() {
        try {
            // Get all today's reservations for all fields
            const responses = await Promise.all([
                fetch('http://localhost:3000/api/fields'),
                fetch(`http://localhost:3000/api/reservations/stats?date=${today}`)
            ]);
            
            const [fieldsResponse, statsResponse] = await Promise.all([
                responses[0].json(),
                responses[1].json()
            ]);
            
            // Get all reservations for today
            let todayReservations = 0;
            let totalHoursBooked = 0;
            
            try {
                const stats = statsResponse;
                todayReservations = stats.count || 0;
                totalHoursBooked = stats.hours || 0;
            } catch (error) {
                console.error("Error parsing stats:", error);
            }
            
            const fieldsCount = fieldsResponse.length;
            const totalAvailableHours = fieldsCount * 14; // 14 hours per day (8 AM to 10 PM)
            const hoursAvailable = totalAvailableHours - totalHoursBooked;
            
            // Update UI
            todayReservationsElement.textContent = todayReservations;
            todayAvailableElement.textContent = `${hoursAvailable} ore`;
            
        } catch (error) {
            showNotification('Eroare la încărcarea statisticilor', true);
        }
    }
    
    // Load reservations
    async function loadReservations(searchQuery = '') {
        try {
            const url = searchQuery 
                ? `http://localhost:3000/api/reservations/search?q=${encodeURIComponent(searchQuery)}`
                : `http://localhost:3000/api/reservations/all`;
                
            const response = await fetch(url);
            const reservations = await response.json();
            
            reservationsBody.innerHTML = '';
            
            if (reservations.length === 0) {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td colspan="6" class="no-data">Nu există rezervări${searchQuery ? ' care să corespundă căutării' : ''}</td>
                `;
                reservationsBody.appendChild(row);
                return;
            }
            
            // Get all field details for the IDs
            const fieldsResponse = await fetch('http://localhost:3000/api/fields');
            const fields = await fieldsResponse.json();
            const fieldMap = {};
            fields.forEach(field => {
                fieldMap[field.id] = field.name;
            });
            
            reservations.forEach(reservation => {
                const row = document.createElement('tr');
                
                // Format date for display
                const displayDate = new Date(reservation.date).toLocaleDateString('ro-RO');
                
                row.innerHTML = `
                    <td>${fieldMap[reservation.field_id] || `Teren #${reservation.field_id}`}</td>
                    <td>${displayDate}</td>
                    <td>${reservation.start_time} - ${reservation.end_time}</td>
                    <td>${reservation.client_name}</td>
                    <td>${reservation.client_phone}</td>
                    <td class="actions-cell">
                        <button class="action-icon edit-btn" data-id="${reservation.id}" title="Editează">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="action-icon delete-btn" data-id="${reservation.id}" title="Șterge">
                            <i class="fas fa-trash-alt"></i>
                        </button>
                    </td>
                `;
                reservationsBody.appendChild(row);
            });
            
            // Add event listeners to reservation action buttons
            document.querySelectorAll('.edit-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const id = btn.getAttribute('data-id');
                    window.location.href = `index.html?edit=${id}`;
                });
            });
            
            document.querySelectorAll('.delete-btn').forEach(btn => {
                btn.addEventListener('click', async () => {
                    if (confirm('Ești sigur că vrei să ștergi această rezervare?')) {
                        const id = btn.getAttribute('data-id');
                        try {
                            const response = await fetch(`http://localhost:3000/api/reservations/${id}`, {
                                method: 'DELETE'
                            });
                            
                            if (response.ok) {
                                showNotification('Rezervare ștearsă cu succes');
                                loadReservations(searchQuery); // Reload reservations
                                loadOverviewStats(); // Update stats
                            } else {
                                showNotification('Eroare la ștergerea rezervării', true);
                            }
                        } catch (error) {
                            showNotification('Eroare la ștergerea rezervării', true);
                        }
                    }
                });
            });
            
        } catch (error) {
            showNotification('Eroare la încărcarea rezervărilor', true);
        }
    }
    
    // Initialize charts
    async function initializeCharts() {
        try {
            // Get data for charts
            const response = await fetch('http://localhost:3000/api/reservations/stats/charts');
            const chartData = await response.json();
            
            // Reservations by day chart
            const reservationsCtx = document.getElementById('reservations-chart').getContext('2d');
            new Chart(reservationsCtx, {
                type: 'bar',
                data: {
                    labels: ['Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă', 'Duminică'],
                    datasets: [{
                        label: 'Număr de Rezervări',
                        data: chartData.byDay || [0, 0, 0, 0, 0, 0, 0],
                        backgroundColor: 'rgba(0, 71, 171, 0.7)',
                        borderColor: '#0047AB',
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true,
                    scales: {
                        y: {
                            beginAtZero: true,
                            ticks: {
                                precision: 0
                            }
                        }
                    }
                }
            });
            
            // Fields popularity chart
            const fieldsCtx = document.getElementById('fields-chart').getContext('2d');
            new Chart(fieldsCtx, {
                type: 'pie',
                data: {
                    labels: chartData.fieldLabels || ['Teren 1', 'Teren 2'],
                    datasets: [{
                        data: chartData.fieldCounts || [0, 0],
                        backgroundColor: [
                            'rgba(0, 71, 171, 0.7)',
                            'rgba(30, 58, 138, 0.7)',
                            'rgba(66, 133, 244, 0.7)',
                            'rgba(132, 181, 255, 0.7)'
                        ],
                        borderColor: [
                            '#0047AB',
                            '#1e3a8a',
                            '#4285f4',
                            '#84b5ff'
                        ],
                        borderWidth: 1
                    }]
                },
                options: {
                    responsive: true
                }
            });
        } catch (error) {
            console.error('Error initializing charts:', error);
        }
    }
    
    // Search functionality
    searchBtn.addEventListener('click', () => {
        const query = reservationSearch.value.trim();
        loadReservations(query);
    });
    
    reservationSearch.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const query = reservationSearch.value.trim();
            loadReservations(query);
        }
    });
    
    // Check today button
    checkTodayBtn.addEventListener('click', () => {
        window.location.href = `index.html?date=${today}`;
    });
    
    // Show notification
    function showNotification(message, isError = false) {
        notificationDiv.textContent = message;
        notificationDiv.className = isError ? 'notification error' : 'notification';
        notificationDiv.style.display = 'block';
        
        setTimeout(() => {
            notificationDiv.style.display = 'none';
        }, 3000);
    }

    // Load user's reservations with improved display
    async function loadUserReservations(isRefresh = false) {
        try {
            if (isRefresh) {
                // Show loading indicator
                const loadingRow = document.createElement('tr');
                loadingRow.innerHTML = '<td colspan="4" class="loading-data">Se încarcă rezervările...</td>';
                myReservationsTable.innerHTML = '';
                myReservationsTable.appendChild(loadingRow);
            }
            
            const response = await fetch('/api/my-reservations', {
                credentials: 'include'
            });
            
            if (!response.ok) {
                throw new Error('Failed to load reservations');
            }
            
            const reservations = await response.json();
            
            // Clear table
            myReservationsTable.innerHTML = '';
            
            // Filtrăm pentru a afișa doar rezervările confirmate sau completate, nu cele cu plată în așteptare
            const confirmedReservations = reservations.filter(res => 
                res.status === 'confirmed' || 
                res.payment_status === 'completed' || 
                res.payment_method === 'later'
            );
            
            if (confirmedReservations.length === 0) {
                const row = document.createElement('tr');
                row.innerHTML = `<td colspan="4" class="no-data">Nu ai nicio rezervare activă.</td>`;
                myReservationsTable.appendChild(row);
                return;
            }
            
            // Check if we have a last reservation to highlight
            const lastReservationData = localStorage.getItem('lastReservation');
            let lastReservation = null;
            if (lastReservationData) {
                lastReservation = JSON.parse(lastReservationData);
                // Only highlight if it's recent (less than 5 minutes old)
                const fiveMinutesAgo = new Date().getTime() - (5 * 60 * 1000);
                if (lastReservation.timestamp < fiveMinutesAgo) {
                    lastReservation = null;
                    localStorage.removeItem('lastReservation');
                }
            }
            
            // Sort reservations - upcoming first, then by date
            const today = new Date().toISOString().split('T')[0];
            confirmedReservations.sort((a, b) => {
                // First sort by past/upcoming
                const aPast = a.date < today;
                const bPast = b.date < today;
                if (aPast !== bPast) return aPast ? 1 : -1;
                
                // Then by date
                const dateComparison = a.date.localeCompare(b.date);
                if (dateComparison !== 0) return dateComparison;
                
                // Then by start time
                return a.start_time.localeCompare(b.start_time);
            });
            
            // Add each reservation to the table
            confirmedReservations.forEach(reservation => {
                const row = document.createElement('tr');
                
                // Check if this is the newly created reservation
                const isNewReservation = lastReservation && lastReservation.id === reservation.id;
                
                // Check if the reservation is upcoming or past
                const isPast = reservation.date < today;
                
                // Add classes for styling
                if (isPast) {
                    row.classList.add('past-reservation');
                } else {
                    row.classList.add('upcoming-reservation');
                }
                
                // Add special highlight for new reservations
                if (isNewReservation) {
                    row.classList.add('new-reservation');
                }
                
                // Format date for display
                const date = new Date(reservation.date);
                const formattedDate = date.toLocaleDateString('ro-RO', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                });
                
                // Payment status badge
                let paymentStatusBadge = '';
                if (reservation.payment_status === 'completed' || (lastReservation && lastReservation.paid)) {
                    paymentStatusBadge = '<span class="payment-status status-completed">Plătit</span>';
                } else if (reservation.payment_method && reservation.payment_method !== 'later') {
                    paymentStatusBadge = '<span class="payment-status status-pending">Plată în curs</span>';
                }
                
                row.innerHTML = `
                    <td>
                        <strong>${reservation.field_name}</strong>
                        ${isNewReservation ? '<span class="new-tag">Nou</span>' : ''}
                        ${paymentStatusBadge}
                    </td>
                    <td>${formattedDate}</td>
                    <td>${reservation.start_time} - ${reservation.end_time}</td>
                    <td>
                        ${!isPast ? `
                            <button class="action-icon cancel-btn" data-id="${reservation.id}" title="Anulează rezervarea">
                                <i class="fas fa-times-circle"></i> Anulează
                            </button>
                        ` : `
                            <span class="completed-text"><i class="fas fa-check-circle"></i> Completată</span>
                        `}
                    </td>
                `;
                
                myReservationsTable.appendChild(row);
                
                // Scroll to the newly created reservation
                if (isNewReservation) {
                    setTimeout(() => {
                        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 500);
                }
            });
            
            // Verificăm dacă avem rezervări cu plată în așteptare
            const pendingPaymentReservations = reservations.filter(res => 
                res.status === 'pending_payment' &&
                res.payment_status === 'pending'
            );
            
            if (pendingPaymentReservations.length > 0) {
                // Adăugăm un rând de separare pentru rezervările în așteptare
                const separatorRow = document.createElement('tr');
                separatorRow.innerHTML = `
                    <td colspan="4" class="pending-payment-separator">
                        <strong>Rezervări cu plată în așteptare</strong>
                        <p>Aceste rezervări nu sunt confirmate până la finalizarea plății</p>
                    </td>
                `;
                myReservationsTable.appendChild(separatorRow);
                
                // Adăugăm rezervările cu plată în așteptare
                pendingPaymentReservations.forEach(reservation => {
                    const row = document.createElement('tr');
                    row.classList.add('pending-payment-reservation');
                    
                    // Format date for display
                    const date = new Date(reservation.date);
                    const formattedDate = date.toLocaleDateString('ro-RO', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric'
                    });
                    
                    row.innerHTML = `
                        <td>
                            <strong>${reservation.field_name}</strong>
                            <span class="payment-status status-pending">În așteptare</span>
                        </td>
                        <td>${formattedDate}</td>
                        <td>${reservation.start_time} - ${reservation.end_time}</td>
                        <td>
                            <button class="action-icon finish-payment-btn" data-id="${reservation.id}" 
                                    data-order-id="${reservation.payment_intent_id}" title="Finalizează plata">
                                <i class="fas fa-credit-card"></i> Finalizează
                            </button>
                            <button class="action-icon cancel-pending-btn" data-id="${reservation.id}" title="Anulează rezervarea">
                                <i class="fas fa-times-circle"></i> Anulează
                            </button>
                        </td>
                    `;
                    
                    myReservationsTable.appendChild(row);
                });
                
                // Adăugăm eveniment pentru butonul de finalizare a plății
                document.querySelectorAll('.finish-payment-btn').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        const orderId = btn.getAttribute('data-order-id');
                        // Redirect la PayPal pentru finalizarea plății
                        try {
                            const response = await fetch('/api/payment/config');
                            const config = await response.json();
                            
                            // Construim URL-ul pentru finalizarea plății
                            const paypalUrl = `https://www.paypal.com/checkoutnow?token=${orderId}`;
                            window.open(paypalUrl, '_blank');
                        } catch (error) {
                            console.error('Error redirecting to PayPal:', error);
                            showNotification('Eroare la redirecționarea către PayPal', true);
                        }
                    });
                });
                
                // Adăugăm eveniment pentru butonul de anulare a rezervării în așteptare
                document.querySelectorAll('.cancel-pending-btn').forEach(btn => {
                    btn.addEventListener('click', async (e) => {
                        if (confirm('Ești sigur că vrei să anulezi această rezervare în așteptare?')) {
                            const reservationId = btn.getAttribute('data-id');
                            await cancelPendingReservation(reservationId);
                        }
                    });
                });
            }
            
            // If this was a refresh, show notification
            if (isRefresh) {
                showNotification('Rezervările au fost actualizate');
            }
            
        } catch (error) {
            console.error('Error loading reservations:', error);
            showNotification('Eroare la încărcarea rezervărilor', true);
        }
    }
    
    // Function to cancel a pending reservation
    async function cancelPendingReservation(reservationId) {
        try {
            const response = await fetch(`/api/reservations/${reservationId}/cancel-pending-payment`, {
                method: 'DELETE',
                credentials: 'include'
            });
            
            if (!response.ok) {
                throw new Error('Failed to cancel pending reservation');
            }
            
            showNotification('Rezervarea în așteptare a fost anulată cu succes');
            loadUserReservations(); // Reload the reservations
            
        } catch (error) {
            showNotification('Eroare la anularea rezervării', true);
        }
    }
});
