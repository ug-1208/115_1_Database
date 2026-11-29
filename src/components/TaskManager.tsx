import { useState, useEffect } from "react";

import { supabase } from "../supabaseClient";

interface Task {
  id: number;
  title: string;
  description: string;
  email?: string;
  created_at?: string;
}

function TaskManager() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTask, setNewTask] = useState({ title: "", description: "" });
  const [newDescription, setNewDescription] = useState("");

  // Read: load all tasks (runs once when the page opens)
  const fetchTasks = async () => {
    const { data, error } = await supabase.from("tasks").select("*");

    if (error) {
      console.error("Error fetching tasks:", error);
      return;
    }

    setTasks(data ?? []);
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  // Create: add a new task, saving the signed-in user's email with it
  const handleSubmit = async (e: React.FormEvent) => { //async宣告非同步函式；await等待Promise完成後，再繼續執行函式內的後續程式
    e.preventDefault();

    const {
      data: { user },
    } = await supabase.auth.getUser(); //向Auth伺服器取得並驗證目前的使用者資訊

    const { data, error } = await supabase
      .from("tasks") //指定操作table：tasks
      .insert({ ...newTask, email: user?.email }) //新增一筆資料
      //...newTask：...是展開語法，將原有物件的屬性與新增的 email 合併成一個新物件
      //user?.email：如果user存在就取得email，如果沒有就回傳undefined，避免直接發生存取錯誤
      .select(); //回傳新增後的資料

      //等於SQL
      //INSERT INTO tasks (title, description, email)
      //VALUES ('Homework', 'Finish SQL assignment', 'student@example.com');

    if (error) {
      console.error("Error inserting task:", error); //沒有email就會拒絕新增資料，回傳錯誤
      return;
    }

    if (data) {
      setTasks((prev) => [...prev, ...data]); //合併新增的任務，放進舊有的任務陣列
    }
    setNewTask({ title: "", description: "" }); //清空輸入欄位，方便新增下一筆任務
  };

  // Delete: remove a task by id
  const deleteTask = async (id: number) => {
    const { error } = await supabase.from("tasks").delete().eq("id", id);

    if (error) {
      console.error("Error deleting task:", error);
      return;
    }

    setTasks((prev) => prev.filter((task) => task.id !== id));
    //setTasks()是更新新任務清單狀態
    //prev更新前的任務陣列
    //.filter()篩選陣列，產生新的
    //(task) =>是逐一處理陣列中的任務
    //!==是嚴格不等於
    //task.id !== id 保留ID不等於欲刪除ID的任務
  };

  // Update: change a task's description by id
  const updateTask = async (id: number) => { //id: number是接受數字型別的任務ID
    const { error } = await supabase
      .from("tasks")
      .update({ description: newDescription })
      .eq("id", id); //.ed就是Equal的意思 在SQL中代表WHERE

    if (error) {
      console.error("Error updating task:", error);
      return;
    }

    setTasks((prev) =>
      prev.map((task) =>
        task.id === id ? { ...task, description: newDescription } : task
        //條件 ? 條件成立時的值 : 條件不成立時的值
      )
    );
  };

  return (
    <div className="task-manager">
      <form onSubmit={handleSubmit} className="task-form">
        <input
          type="text"
          placeholder="Task Title"
          value={newTask.title}
          onChange={(e) =>
            setNewTask((prev) => ({ ...prev, title: e.target.value }))
          }
        />
        <textarea
          placeholder="Task Description"
          value={newTask.description}
          onChange={(e) =>
            setNewTask((prev) => ({ ...prev, description: e.target.value }))
          }
        />
        <button type="submit">Add Task</button>
      </form>

      <ul className="task-list">
        {tasks.map((task) => (
          <li key={task.id} className="task-item">
            <h3>{task.title}</h3>
            <p>{task.description}</p>

            <textarea
              placeholder="Updated description"
              onChange={(e) => setNewDescription(e.target.value)}
            />
            <button onClick={() => updateTask(task.id)}>Edit</button>
            <button onClick={() => deleteTask(task.id)}>Delete</button>
          </li>
        ))}
      </ul>

      {tasks.length === 0 && (
        <p className="empty-state">
          No tasks yet. Add a task above.
        </p>
      )}
    </div>
  );
}

export default TaskManager;
