document.addEventListener('DOMContentLoaded', () => {
    // DOM elements
    const paymentMethodRadios = document.querySelectorAll('input[name="payment-method"]');
    const paypalContainer = document.getElementById('paypal-button-container');
    const submitButton = document.getElementById('submit-button');
    const reservationForm = document.getElementById('reservation-form');
    
    // Payment state
    let paypalButtonsInitialized = false;
    let reservationData = null;
    let paypalButtons = null;
    let paymentConfig = null;
    let paypalButtonReference = null; // Add a reference to the PayPal button element
    let reservationFormData = null; // Va stoca datele formularului, nu ID-ul rezervării
    
    // Initialize payment gateways
    async function initializePaymentGateways() {
        try {
            // Fetch public keys and configuration
            const response = await fetch('/api/payment/config');
            paymentConfig = await response.json();
            
            // Update PayPal SDK with client ID and force login options
            const paypalScript = document.getElementById('paypal-script');
            // Modificam configurarea pentru a permite folosirea conturilor de sandbox mai ușor
            paypalScript.src = `https://www.paypal.com/sdk/js?client-id=${paymentConfig.paypalClientId}&currency=EUR&commit=true&intent=capture&disable-funding=card,credit,venmo,sepa,bancontact`;
            
            // Afișăm informațiile de test când suntem în modul PayPal
            const paymentMethodRadios = document.querySelectorAll('input[name="payment-method"]');
            paymentMethodRadios.forEach(radio => {
                radio.addEventListener('change', function() {
                    const testInfo = document.querySelector('.paypal-test-info');
                    if (testInfo) {
                        testInfo.style.display = this.value === 'paypal' ? 'block' : 'none';
                    }
                });
            });
            
            console.log('Gateway-uri de plată inițializate cu succes');
        } catch (error) {
            console.error('Error initializing payment gateways:', error);
            showNotification('Eroare la inițializarea metodelor de plată', true);
        }
    }
    
    // Call initialization
    initializePaymentGateways();
    
    // Event listeners for payment method selection
    paymentMethodRadios.forEach(radio => {
        radio.addEventListener('change', updatePaymentUI);
    });
    
    // Update UI based on selected payment method
    function updatePaymentUI() {
        const selectedMethod = document.querySelector('input[name="payment-method"]:checked').value;
        
        // Hide all payment containers
        paypalContainer.style.display = 'none';
        
        // Show selected payment method UI
        if (selectedMethod === 'paypal') {
            paypalContainer.style.display = 'block';
            if (!paypalButtonsInitialized) {
                initializePayPalButtons();
            }
        }
        
        // Update submit button text
        if (selectedMethod === 'later') {
            submitButton.textContent = 'Rezervă Acum și Plătește la Fața Locului';
        } else if (selectedMethod === 'paypal') {
            submitButton.textContent = 'Continuă cu PayPal';
        }
    }
    
    // Initialize PayPal Buttons
    function initializePayPalButtons() {
        if (paypalButtonsInitialized || !window.paypal) return;
        
        // Wait for PayPal SDK to load
        if (!window.paypal.Buttons) {
            setTimeout(initializePayPalButtons, 500);
            return;
        }
        
        // Create PayPal buttons
        paypalButtons = window.paypal.Buttons({
            style: {
                layout: 'vertical',
                color: 'blue',
                shape: 'rect',
                label: 'paypal' // Modificat din 'pay' în 'paypal' pentru a arăta logo-ul PayPal
            },
            // Eliminăm fundingSource pentru a permite opțiunile implicite de autentificare PayPal
            createOrder: async (data, actions) => {
                if (!reservationFormData) {
                    const dataCollected = await collectReservationData();
                    if (!dataCollected) {
                        throw new Error('Datele rezervării nu au fost colectate');
                    }
                }
                
                // Create PayPal order
                try {
                    const response = await fetch('/api/payment/paypal/create-order-pending', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        credentials: 'include',
                        body: JSON.stringify({
                            amount: reservationFormData.amount,
                            metadata: {
                                field_id: reservationFormData.field_id,
                                field_name: reservationFormData.field_name,
                                date: reservationFormData.date,
                                start_time: reservationFormData.start_time,
                                end_time: reservationFormData.end_time,
                                client_name: reservationFormData.client_name
                            }
                        })
                    });
                    
                    const orderData = await response.json();
                    
                    if (!response.ok) {
                        throw new Error(orderData.error || 'Failed to create PayPal order');
                    }
                    
                    return orderData.orderId;
                } catch (error) {
                    console.error('Error creating PayPal order:', error);
                    showNotification('Eroare la procesarea plății PayPal', true);
                    throw error;
                }
            },
            onApprove: async (data, actions) => {
                try {
                    // Show loading state
                    showPaymentLoading(true);
                    
                    // Capture the funds
                    const response = await fetch('/api/payment/paypal/capture', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        credentials: 'include',
                        body: JSON.stringify({
                            orderId: data.orderID
                        })
                    });
                    
                    const result = await response.json();
                    
                    if (!response.ok || !result.success) {
                        throw new Error(result.error || 'Payment capture failed');
                    }
                    
                    // Create reservation after payment
                    const reservationResult = await createReservationAfterPayment(data);
                    
                    // Payment successful
                    showNotification('Plată efectuată cu succes! Rezervarea a fost confirmată.');
                    redirectAfterPayment(reservationResult);
                } catch (error) {
                    console.error('PayPal capture error:', error);
                    showNotification('Eroare la finalizarea plății. Vă rugăm încercați din nou.', true);
                } finally {
                    showPaymentLoading(false);
                }
            },
            onError: (err) => {
                console.error('PayPal error:', err);
                showNotification('Eroare la procesarea plății PayPal', true);
            }
        });
        
        // Render PayPal buttons
        paypalButtons.render('#paypal-button-container');
        paypalButtonsInitialized = true;
        
        // Store the PayPal button DOM element for programmatic clicking
        setTimeout(() => {
            paypalButtonReference = document.querySelector('#paypal-button-container .paypal-button-number-0');
        }, 1000);
    }
    
    // Colectează datele rezervării fără a o crea efectiv în baza de date
    async function collectReservationData() {
        if (!reservationForm) return false;
        
        const fieldId = document.getElementById('field').value;
        const date = document.getElementById('date').value;
        const startTime = document.getElementById('start-time').value;
        const endTime = document.getElementById('end-time').value;
        const name = document.getElementById('name').value;
        const phone = document.getElementById('phone').value;
        
        // Validation
        if (!fieldId || !date || !startTime || !endTime || !name || !phone) {
            showNotification('Vă rugăm completați toate câmpurile', true);
            return false;
        }
        
        try {
            // Verificăm doar disponibilitatea, fără a crea rezervarea încă
            const checkResponse = await fetch('/api/reservations/check-availability', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify({
                    field_id: fieldId,
                    date,
                    start_time: startTime,
                    end_time: endTime
                })
            });
            
            const checkResult = await checkResponse.json();
            
            if (!checkResponse.ok) {
                throw new Error(checkResult.error || 'Verificarea disponibilității a eșuat');
            }
            
            if (!checkResult.available) {
                showNotification('Intervalul orar selectat nu mai este disponibil', true);
                return false;
            }
            
            // Obținem prețul pentru intervalul selectat
            const fieldResponse = await fetch(`/api/fields/${fieldId}`);
            const fieldData = await fieldResponse.json();
            
            const startHour = parseInt(startTime.split(':')[0]);
            const endHour = parseInt(endTime.split(':')[0]);
            const hours = endHour - startHour;
            const amount = hours * fieldData.hourly_rate;
            
            // Stocăm datele rezervării pentru utilizare ulterioară
            reservationFormData = {
                field_id: fieldId,
                date,
                start_time: startTime,
                end_time: endTime,
                client_name: name,
                client_phone: phone,
                amount: amount,
                field_name: fieldData.name
            };
            
            return true;
        } catch (error) {
            console.error('Error collecting reservation data:', error);
            showNotification('Eroare la verificarea disponibilității: ' + error.message, true);
            return false;
        }
    }
    
    // Înlocuim vechiul createReservation cu unul nou care efectiv creează rezervarea
    async function createReservationAfterPayment(paymentDetails) {
        if (!reservationFormData) {
            throw new Error('Date de rezervare lipsă');
        }
        
        try {
            const response = await fetch('/api/reservations/create-after-payment', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify({
                    ...reservationFormData,
                    payment_method: 'paypal',
                    payment_intent_id: paymentDetails.orderId,
                    payment_status: 'completed'
                })
            });
            
            const result = await response.json();
            
            if (!response.ok) {
                throw new Error(result.error || 'Eroare la crearea rezervării');
            }
            
            return result;
        } catch (error) {
            console.error('Error creating reservation after payment:', error);
            throw error;
        }
    }
    
    // Programmatically start PayPal payment flow with faster redirect
    async function startPayPalPaymentFlow() {
        try {
            // Show a minimal loading indicator just on the button
            const submitBtn = document.getElementById('submit-button');
            const originalText = submitBtn.textContent;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Se procesează...';
            submitBtn.disabled = true;
            
            // Modificăm mesajul notificării pentru a clarifica procesul
            showNotification('Se inițiază plata prin PayPal. Rezervarea devine activă DOAR după confirmarea plății!');
            
            // Înlocuim crearea rezervării cu colectarea datelor (dacă nu s-a făcut deja)
            if (!reservationFormData) {
                const dataCollected = await collectReservationData();
                if (!dataCollected) {
                    submitBtn.innerHTML = originalText;
                    submitBtn.disabled = false;
                    return false;
                }
            }
            
            // Create PayPal order directly through our API using reservation data
            console.log('Initiating PayPal payment for temp reservation');
            
            const response = await fetch('/api/payment/paypal/create-order-pending', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify({
                    amount: reservationFormData.amount,
                    metadata: {
                        field_id: reservationFormData.field_id,
                        field_name: reservationFormData.field_name,
                        date: reservationFormData.date,
                        start_time: reservationFormData.start_time,
                        end_time: reservationFormData.end_time,
                        client_name: reservationFormData.client_name,
                        client_phone: reservationFormData.client_phone // Adăugăm telefonul pentru rezervare
                    }
                })
            });
            
            // Check for server errors first
            if (!response.ok) {
                const errorText = await response.text();
                console.error('Server error response:', errorText);
                
                try {
                    // Try to parse as JSON if possible
                    const errorJson = JSON.parse(errorText);
                    throw new Error(errorJson.error || 'Eroare la comunicarea cu serverul de plăți');
                } catch (e) {
                    // If parsing fails, use the raw text
                    throw new Error(`Eroare la comunicarea cu serverul de plăți (${response.status})`);
                }
            }
            
            // Process response
            const orderData = await response.json();
            console.log('PayPal order created successfully:', orderData);
            
            if (!orderData.orderId || !orderData.approveUrl) {
                throw new Error('Răspunsul serverului nu conține informațiile necesare pentru plată');
            }
            
            // Salvăm ID-ul rezervării temporare pentru verificare
            const pendingReservationData = {
                ...reservationFormData,
                timestamp: new Date().getTime(),
                orderId: orderData.orderId,
                reservationId: orderData.reservationId // Acum primim ID-ul rezervării de la server
            };
            
            // Save reservation info to localStorage before redirecting
            localStorage.setItem('pendingPayPalReservation', JSON.stringify(pendingReservationData));
            
            console.log('Redirecting to PayPal approval URL:', orderData.approveUrl);
            
            // Immediately redirect to PayPal with no delay
            window.location.href = orderData.approveUrl;
            
            return true;
        } catch (error) {
            console.error('PayPal payment error:', error);
            
            // Show a more descriptive error message
            let errorMessage = 'Eroare la inițierea plății PayPal';
            
            if (error.message.includes('authentication failed')) {
                errorMessage = 'Eroare de autentificare PayPal. Vă rugăm să contactați administratorul.';
            } else if (error.message.includes('communicating with PayPal')) {
                errorMessage = 'Nu s-a putut comunica cu serverul PayPal. Verificați conexiunea la internet.';
            } else {
                errorMessage += ': ' + error.message;
            }
            
            showNotification(errorMessage, true);
            submitBtn.innerHTML = originalText;
            submitBtn.disabled = false;
            return false;
        }
    }
    
    // Show payment loading state
    function showPaymentLoading(isLoading) {
        if (isLoading) {
            // Disable form inputs
            Array.from(reservationForm.elements).forEach(element => {
                element.disabled = true;
            });
            
            // Add loading indicator
            const loadingDiv = document.createElement('div');
            loadingDiv.id = 'payment-loading';
            loadingDiv.className = 'loading-payment';
            loadingDiv.innerHTML = '<i class="fas fa-spinner"></i> Procesare plată...';
            reservationForm.appendChild(loadingDiv);
        } else {
            // Enable form inputs
            Array.from(reservationForm.elements).forEach(element => {
                element.disabled = false;
            });
            
            // Remove loading indicator
            const loadingDiv = document.getElementById('payment-loading');
            if (loadingDiv) loadingDiv.remove();
        }
    }
    
    // Redirect after successful payment
    function redirectAfterPayment(reservationResult) {
        if (reservationResult && reservationResult.id) {
            // Store data in localStorage to highlight in dashboard
            localStorage.setItem('lastReservation', JSON.stringify({
                id: reservationResult.id,
                field_id: reservationResult.field_id,
                field_name: reservationResult.field_name,
                date: reservationResult.date,
                start_time: reservationResult.start_time,
                end_time: reservationResult.end_time,
                timestamp: new Date().getTime(),
                paid: true
            }));
            
            // Redirect to dashboard after delay
            setTimeout(() => {
                window.location.href = '/dashboard';
            }, 2000);
        }
    }
    
    // Show notification function (copied from app.js for consistency)
    function showNotification(message, isError = false) {
        const notificationDiv = document.getElementById('notification');
        if (!notificationDiv) return;
        
        notificationDiv.textContent = message;
        notificationDiv.className = isError ? 'notification error' : 'notification';
        notificationDiv.style.display = 'block';
        
        setTimeout(() => {
            notificationDiv.style.display = 'none';
        }, 5000); // Longer timeout for payment messages
    }
    
    // Modify the original form submission to handle payments
    if (reservationForm) {
        reservationForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const selectedPaymentMethod = document.querySelector('input[name="payment-method"]:checked').value;
            
            // Pentru metoda "later" (plata la fața locului), creăm rezervarea imediat
            if (selectedPaymentMethod === 'later') {
                // Colectăm datele
                const dataCollected = await collectReservationData();
                if (!dataCollected) {
                    return; // Exit if data collection failed
                }
                
                try {
                    // Facem cerere directă la /api/reservations pentru a crea rezervarea
                    const response = await fetch('/api/reservations', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        credentials: 'include',
                        body: JSON.stringify(reservationFormData)
                    });
                    
                    const result = await response.json();
                    
                    if (!response.ok) {
                        throw new Error(result.error || 'Failed to create reservation');
                    }
                    
                    // Store reservation data for display in dashboard
                    localStorage.setItem('lastReservation', JSON.stringify({
                        id: result.id,
                        field_id: reservationFormData.field_id,
                        field_name: reservationFormData.field_name,
                        date: reservationFormData.date,
                        start_time: reservationFormData.start_time,
                        end_time: reservationFormData.end_time,
                        timestamp: new Date().getTime()
                    }));
                    
                    // Aici păstrăm mesajul pentru plata la fața locului
                    showNotification('Rezervare efectuată cu succes! Veți plăti la fața locului.');
                    redirectAfterPayment(result);
                } catch (error) {
                    console.error('Error creating reservation:', error);
                    showNotification('Eroare la crearea rezervării: ' + error.message, true);
                }
                return;
            }
            
            // Pentru PayPal, DOAR colectăm datele și începem fluxul de plată
            if (selectedPaymentMethod === 'paypal') {
                // Afișăm un mesaj clar că rezervarea nu este creată încă
                showNotification('Atenție: Rezervarea se va crea DOAR după finalizarea plății prin PayPal!');
                
                // Pornește fluxul PayPal fără a crea rezervare
                await startPayPalPaymentFlow();
            }
        });
    }
});
