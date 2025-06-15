// La începutul fișierului, declară funcția submitReservation ca globală
window.submitReservation = null;
window.loadFields = null; // Make loadFields globally accessible

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const fieldSelect = document.getElementById('field');
    const checkFieldSelect = document.getElementById('check-field');
    const reservationForm = document.getElementById('reservation-form');
    const startTimeSelect = document.getElementById('start-time');
    const endTimeSelect = document.getElementById('end-time');
    const checkAvailabilityBtn = document.getElementById('check-availability');
    const notificationDiv = document.getElementById('notification');
    const reservationTable = document.getElementById('reservation-table')?.querySelector('tbody');
    
    // Set minimum date to today for date inputs
    const today = new Date().toISOString().split('T')[0];
    if (document.getElementById('date')) {
        document.getElementById('date').min = today;
        document.getElementById('date').value = today;
    }
    
    if (document.getElementById('check-date')) {
        document.getElementById('check-date').min = today;
        document.getElementById('check-date').value = today;
    }
    
    // Auto-fill user data if logged in
    const userData = JSON.parse(localStorage.getItem('user'));
    if (userData) {
        // Try to auto-fill user fields in the reservation form
        if (document.getElementById('name') && !document.getElementById('name').value) {
            document.getElementById('name').value = userData.name || '';
        }
        
        // If user has phone in profile, fill it too
        try {
            fetch('/api/user-details', {
                credentials: 'include'
            }).then(res => res.json())
              .then(data => {
                  if (data.phone && document.getElementById('phone')) {
                      document.getElementById('phone').value = data.phone;
                  }
              })
              .catch(err => console.log('Could not fetch user details'));
        } catch (error) {
            // Ignore if this fails
        }
    }
    
    // Load fields from API - make sure we don't add duplicates
    async function loadFields() {
        try {
            console.log("Loading fields...");
            
            // Clear existing options completely
            if (fieldSelect) {
                fieldSelect.innerHTML = '<option value="">-- Alege terenul preferat --</option>';
            }
            if (checkFieldSelect) {
                checkFieldSelect.innerHTML = '<option value="">-- Selectează terenul --</option>';
            }
            
            const response = await fetch('/api/fields');
            if (!response.ok) {
                throw new Error('Failed to fetch fields');
            }
            
            const fields = await response.json();
            
            // Check if we got any fields
            if (!fields || fields.length === 0) {
                showNotification('Nu s-au găsit terenuri disponibile în baza de date.', true);
                return;
            }
            
            // Set a tracking attribute to avoid duplicate loadFields calls
            if (fieldSelect) fieldSelect.dataset.fieldsLoaded = "true";
            if (checkFieldSelect) checkFieldSelect.dataset.fieldsLoaded = "true";
            
            // Populate field selects
            fields.forEach(field => {
                const option = document.createElement('option');
                option.value = field.id;
                option.textContent = `${field.name} - ${field.hourly_rate} lei/oră`;
                
                if (fieldSelect) fieldSelect.appendChild(option.cloneNode(true));
                if (checkFieldSelect) checkFieldSelect.appendChild(option.cloneNode(true));
            });
            
            console.log(`Loaded ${fields.length} fields successfully`);
        } catch (error) {
            console.error('Error loading fields:', error);
            showNotification('Eroare la încărcarea terenurilor. Vă rugăm încercați din nou.', true);
        }
    }
    
    // Make loadFields available globally so auth-check.js can use it
    window.loadFields = loadFields;
    
    // Check availability for a specific field and date
    async function checkAvailability() {
        if (!checkFieldSelect || !document.getElementById('check-date')) {
            return; // Exit if elements don't exist
        }

        const fieldId = checkFieldSelect.value;
        const date = document.getElementById('check-date').value;
        
        if (!fieldId || !date) {
            showNotification('Vă rugăm selectați un teren și o dată', true);
            return;
        }
        
        try {
            // Clear existing rows
            reservationTable.innerHTML = '';
            
            // Create time slots for the day (8am to 10pm)
            const timeSlots = [];
            for (let hour = 8; hour < 22; hour++) {
                const startTime = `${hour.toString().padStart(2, '0')}:00`;
                const endTime = `${(hour + 1).toString().padStart(2, '0')}:00`;
                timeSlots.push({ startTime, endTime, booked: false });
            }
            
            // Get reservations for this field and date
            const response = await fetch(`http://localhost:3000/api/reservations?field_id=${fieldId}&date=${date}`);
            const reservations = await response.json();
            
            // Get user data from localStorage
            const userData = JSON.parse(localStorage.getItem('user')) || {};
            const userId = userData.id;
            
            // Mark booked time slots
            reservations.forEach(reservation => {
                const startHour = parseInt(reservation.start_time.split(':')[0]);
                const endHour = parseInt(reservation.end_time.split(':')[0]);
                
                for (let hour = startHour; hour < endHour; hour++) {
                    const index = hour - 8; // Offset from 8am
                    if (index >= 0 && index < timeSlots.length) {
                        timeSlots[index].booked = true;
                        timeSlots[index].clientName = reservation.client_name;
                        // Flag if this reservation belongs to the current user
                        timeSlots[index].isOwnReservation = userId && reservation.user_id === userId;
                        timeSlots[index].reservationId = reservation.id;
                    }
                }
            });
            
            // Create table rows
            timeSlots.forEach(slot => {
                const row = document.createElement('tr');
                
                if (slot.isOwnReservation) {
                    row.classList.add('my-reservation');
                }
                
                const timeCell = document.createElement('td');
                timeCell.textContent = `${slot.startTime} - ${slot.endTime}`;
                row.appendChild(timeCell);
                
                const statusCell = document.createElement('td');
                if (slot.booked) {
                    statusCell.className = slot.isOwnReservation ? 'booked my-reservation' : 'booked';
                    statusCell.textContent = slot.isOwnReservation ? 'Rezervat de tine' : 'Rezervat';
                } else {
                    statusCell.className = 'available';
                    statusCell.textContent = 'Disponibil';
                }
                row.appendChild(statusCell);
                
                const nameCell = document.createElement('td');
                if (slot.booked) {
                    if (slot.isOwnReservation) {
                        nameCell.innerHTML = `<strong>Tu</strong> - ${slot.clientName}`;
                        nameCell.classList.add('my-reservation');
                    } else {
                        nameCell.textContent = slot.clientName;
                    }
                } else {
                    nameCell.textContent = '-';
                }
                row.appendChild(nameCell);
                
                reservationTable.appendChild(row);
            });
        } catch (error) {
            console.error('Error checking availability:', error);
            showNotification('Eroare la verificarea disponibilității', true);
        }
    }
    
    // Add event listener to sync end time with start time
    if (startTimeSelect && endTimeSelect) {
        startTimeSelect.addEventListener('change', () => {
            const startHour = startTimeSelect.value;
            
            if (!startHour) {
                // If no start time selected, reset end time
                endTimeSelect.value = '';
                return;
            }
            
            // Disable all end time options before start time
            Array.from(endTimeSelect.options).forEach(option => {
                if (option.value && option.value <= startHour) {
                    option.disabled = true;
                } else {
                    option.disabled = false;
                }
            });
            
            // If current end time is now invalid, set to start time + 1 hour
            if (!endTimeSelect.value || endTimeSelect.value <= startHour) {
                // Calculate next hour after start time
                const startHourNum = parseInt(startHour.split(':')[0]);
                const nextHour = (startHourNum + 1).toString().padStart(2, '0') + ':00';
                
                // Find and select the option
                const nextOption = Array.from(endTimeSelect.options).find(opt => opt.value === nextHour);
                if (nextOption) {
                    endTimeSelect.value = nextHour;
                }
            }
        });
    }
    
    // Submit reservation
    async function submitReservation(e) {
        e.preventDefault();
        
        if (!fieldSelect || !document.getElementById('date') || 
            !startTimeSelect || !endTimeSelect ||
            !document.getElementById('name') || !document.getElementById('phone')) {
            return; // Exit if elements don't exist
        }

        const fieldId = fieldSelect.value;
        const date = document.getElementById('date').value;
        const startTime = startTimeSelect.value;
        const endTime = endTimeSelect.value;
        const name = document.getElementById('name').value;
        const phone = document.getElementById('phone').value;
        
        // Validation
        if (!fieldId || !date || !startTime || !endTime || !name || !phone) {
            showNotification('Vă rugăm completați toate câmpurile', true);
            return;
        }
        
        // Compare start and end times
        if (startTime >= endTime) {
            showNotification('Ora de sfârșit trebuie să fie după ora de început', true);
            return;
        }
        
        try {
            const response = await fetch('http://localhost:3000/api/reservations', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include', // Include cookies for authentication
                body: JSON.stringify({
                    field_id: fieldId,
                    date,
                    start_time: startTime,
                    end_time: endTime,
                    client_name: name,
                    client_phone: phone
                })
            });
            
            const result = await response.json();
            
            if (response.ok) {
                showNotification('Rezervare efectuată cu succes!');
                
                // If user is logged in, store reservation details temporarily to highlight in dashboard
                const userData = JSON.parse(localStorage.getItem('user'));
                if (userData && userData.id) {
                    // Save reservation info to localStorage to highlight it in dashboard
                    const fieldName = fieldSelect.options[fieldSelect.selectedIndex].textContent;
                    localStorage.setItem('lastReservation', JSON.stringify({
                        id: result.id,
                        field_id: fieldId,
                        field_name: fieldName.split(' - ')[0],
                        date: date,
                        start_time: startTime,
                        end_time: endTime,
                        timestamp: new Date().getTime()
                    }));
                    
                    // No confirmation dialog here, just a notification
                    showNotification('Rezervare efectuată cu succes!');
                    
                    // Optional: We could redirect to dashboard after delay instead of asking
                    // setTimeout(() => { window.location.href = '/dashboard'; }, 2000);
                }
                
                // Reset form
                reservationForm.reset();
                document.getElementById('date').value = today;
                
                // Update the availability table if the same field and date are selected
                if (checkFieldSelect && document.getElementById('check-date') &&
                    checkFieldSelect.value === fieldId && 
                    document.getElementById('check-date').value === date) {
                    checkAvailability();
                }
            } else {
                showNotification(result.error === 'Time slot is already booked' ? 
                    'Intervalul orar este deja rezervat' : 
                    (result.error || 'Eroare la crearea rezervării'), true);
            }
        } catch (error) {
            showNotification('Eroare la trimiterea rezervării', true);
        }
    }
    
    // Make submitReservation available globally
    window.submitReservation = submitReservation;
    
    // Show notification
    function showNotification(message, isError = false) {
        if (!notificationDiv) return;

        notificationDiv.textContent = message;
        notificationDiv.className = isError ? 'notification error' : 'notification';
        notificationDiv.style.display = 'block';
        
        setTimeout(() => {
            notificationDiv.style.display = 'none';
        }, 3000);
    }
    
    // Event Listeners
    // Only load fields if they haven't been loaded yet
    if (fieldSelect && !fieldSelect.dataset.fieldsLoaded) {
        loadFields();
    }
    
    if (reservationForm && !reservationForm.hasSubmitListener) {
        reservationForm.addEventListener('submit', submitReservation);
        reservationForm.hasSubmitListener = true; // Mark that we've added the listener
    }
    
    if (checkAvailabilityBtn) {
        checkAvailabilityBtn.addEventListener('click', checkAvailability);
    }
    
    // Check availability on page load if fields are selected
    if (fieldSelect) {
        fieldSelect.addEventListener('change', () => {
            if (checkFieldSelect && checkFieldSelect.value) {
                checkAvailability();
            }
        });
    }
    
    if (document.getElementById('check-date')) {
        document.getElementById('check-date').addEventListener('change', () => {
            if (checkFieldSelect && checkFieldSelect.value) {
                checkAvailability();
            }
        });
    }
    
    // When the page loads, trigger the start time change event to initialize end time correctly
    if (startTimeSelect && startTimeSelect.value) {
        const event = new Event('change');
        startTimeSelect.dispatchEvent(event);
    }
});
