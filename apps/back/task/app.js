import {addTask, deleteTask, getTask} from "./db.js"
import express from 'express'
import cors from 'cors'
const app=express()
const port=5000

app.use(cors())

// router -------------------------
app.get("/tasks", async(req, res)=>{
    const data=await getTask()
    data.map((d)=>{
        console.log(d.name)
    })
    res.send(data)
})

app.post("/add/task", async(req, res)=>{
    const {name}=req.params
    await addTask(name)
    res.redirect('/tasks')
})

app.get("/delete/:id/task", async(req, res)=>{
    const {id}=req.params
    await deleteTask(id)
    res.redirect('/tasks')
})


// server run---------------------
app.listen(port, ()=>{
    console.log(`server listen ${port}...`)
})