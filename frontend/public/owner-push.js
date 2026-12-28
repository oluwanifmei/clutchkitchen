self.addEventListener('push',event=>{
  const test=event.data?.text()==='test'
  event.waitUntil(self.registration.showNotification(test?'Clutch Kitchen · Test alert':'New Clutch Kitchen order',{
    body:test?'This device can receive order alerts.':'Open Orders to check the details and payment status.',
    icon:'/clutch.svg',silent:false
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/admin#orders'))
})
