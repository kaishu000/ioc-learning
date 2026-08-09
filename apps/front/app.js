const getTasks=async()=>{
    const ul=document.getElementById('ul-tasks')
    const res=await fetch('http://localhost:5000/tasks')
    const data=await res.json()

    data.map((d)=>{
        const li=document.createElement('li')
        li.textContent=d.name
        ul.appendChild(li)
        console.log(d.name)
    })
}